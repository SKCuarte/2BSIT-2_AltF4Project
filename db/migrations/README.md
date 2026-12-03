# Migrations

Add forward-only PostgreSQL migrations here as `NNN_description.sql` (for example, `001_create_users.sql`). Files are applied in lexical filename order and each file plus its tracking row commits in one transaction. Migrations `001` and `002` create and seed the HOPE base tables, `003` creates the role/rights catalogue, `004` links profiles to Supabase Auth, `005` gates effective rights on application approval, `006` protects user-management tables from direct API-role writes, `007` creates protected password reset/setup tokens, and `008` protects the last Superadmin.

Migration `018` adds the reusable `get_product_price_as_of(product_id, target_date)` function. It uses security-definer execution, excludes inactive products, treats all inactive `PRICEHIST` rows as historical, restricts function execution to `authenticated` and `service_role`, and denies client roles direct table access.

## Coordinated Sprint 2 Migration Assignments

The current assignments across the Sprint 2 database PRs are:

| PR | Migration numbers | Change |
| --- | --- | --- |
| #107 | `009`, `010`, `013`–`015` | Dashboard permissions and final effective-rights policy |
| #122 | `011` | Customer payment-term and Product unit constraints |
| #115 | `016`–`017` | Active Customer and Product views |
| #121 | `018` | Product price as-of function (already merged) |

Migration `012` is currently unassigned. On a fresh database, migrations are applied by filename order: `009`, `010`, `011`, `013`–`018`. Migration `018` is already merged and must not be renumbered. A database that has already applied `018` can apply the new, pending `011` forward; it will not rerun or alter `018`. Merge #107 before #115 because the active Customer view depends on the final effective-rights policy. Sync affected branches with `main` and rerun CI after each integration.

Never change or remove an applied migration. Add a new numbered migration instead. Do not put `BEGIN` or `COMMIT` inside migration files; the runner owns the transaction. Audit logging objects are excluded here and reserved for Task 6.

`004_supabase_auth_profiles.sql` requires `public.app_user` and any existing `public.profiles` table to be empty before it adds the required Auth UUID FK and removes legacy password columns. It aborts before changing the schema when either table contains rows. Reconcile existing profiles with Supabase Auth through a separately reviewed backfill plan; never copy password hashes into `auth.users` or bypass the guard. Registration APIs should write to `app_user` by `auth_user_id`; delete an unlinked Auth account if its profile insert fails.

`006_lock_down_user_management_api_access.sql` enables RLS on `app_user` and `user_permission`, revokes their direct privileges from `PUBLIC`, `anon`, and `authenticated`, and initially grants table/sequence access to the server-only `service_role`. Migration 016 later makes `user_permission` read-only to `service_role`; permission writes must use the authorized RPC. Do not expose the service-role secret to clients.

`007_password_reset_token.sql` derives the foreign-key column type from `app_user.id` and supports both `bigint` (the Task 3 migration chain) and `uuid` (the existing main project) without changing account IDs. It stores only 32-byte SHA-256 digests, enables RLS, and grants direct access only to `service_role`. `used_at` is a nullable timestamp rather than a boolean because it records when the token was consumed. The partial unique index allows at most one Active, unused token per user and purpose; it intentionally omits an expiry-time predicate because `now()` is not immutable and expiry changes without a row update. Issuance must deactivate the user's previous Active unused token in the same transaction before inserting its replacement.

Password token lifetimes are application configuration, not schema defaults: use 24 hours for `set_password` and 30 minutes for `reset_password`. Generate at least 32 cryptographically random bytes, encode them URL-safe, show/send the raw token only once, and store only its SHA-256 digest as 32 bytes. Email the link after the database transaction commits; in development, print it once to the console. Never log the raw token or its link. Use constant-time digest comparison in the application layer when comparing digest values; SQL equality is not a constant-time guarantee.

The server validates a candidate digest with this query (bind `$1` as the 32-byte SHA-256 digest and `$2` as the requested purpose):

```sql
SELECT token.id, token.user_id, token.purpose
FROM public.password_reset_token AS token
JOIN public.app_user AS account ON account.id = token.user_id
WHERE token.token_hash = $1::BYTEA
	AND token.purpose = $2::TEXT
	AND token.used_at IS NULL
	AND token.expires_at > CURRENT_TIMESTAMP
	AND token.status = 'Active'
	AND account.is_blocked = FALSE
LIMIT 1;
```

Issue a new token in one server transaction. Bind `$1` to the app user ID, `$2` to the purpose, `$3` to the 32-byte digest, `$4` to the configured expiry timestamp, and `$5` to the optional client IP. The server must roll back if the account-lock query returns no row; commit before delivering the raw token.

```sql
BEGIN;
SELECT id
FROM public.app_user
WHERE id = $1
	AND is_blocked = FALSE
FOR UPDATE;

UPDATE public.password_reset_token
SET status = 'Inactive',
		stamp = 'INVALIDATED system ' || to_char(CURRENT_TIMESTAMP, 'YYYY-MM-DD FMHH12:MI AM')
WHERE user_id = $1
	AND purpose = $2
	AND status = 'Active'
	AND used_at IS NULL;

INSERT INTO public.password_reset_token (
		user_id, purpose, token_hash, expires_at, requested_ip
)
VALUES ($1, $2, $3, $4, $5);
COMMIT;
```

When a token is redeemed, update it conditionally in the same transaction as the password/auth operation: set `used_at = CURRENT_TIMESTAMP`, `status = 'Inactive'`, and a `USED system ...` stamp only when it is still Active, unused, and unexpired. Schedule this cleanup statement as a future team job; it removes expired and consumed rows:

```sql
DELETE FROM public.password_reset_token
WHERE expires_at <= CURRENT_TIMESTAMP OR used_at IS NOT NULL;
```

Run `db/verification/password_reset_token_verification.sql` only against the disposable local/test database with the documented `auth.users` stub. It creates valid, expired, used, and blocked-user fixtures inside a transaction, reports each expected validity result, checks API-role access, and rolls everything back. Never run it against hosted Supabase Auth or Production.

`008_protect_last_superadmin.sql` adds triggers on `app_user` and `role` that reject any change leaving no active, unblocked, approved Superadmin (including `service_role` writes).

`009_protect_dashboard_module_data.sql` enables RLS on the ERP module tables and the effective-rights view, denies direct access to `PUBLIC`, `anon`, and `authenticated`, and grants access to the server-only `service_role`. `013_grant_service_role_catalogue_read.sql` grants that role read-only access to the role, module, and rights catalogues required by server-side dashboard authorization.

`010_admin_implicit_effective_rights.sql` is historical: it originally gave active Admin and Superadmin roles implicit rights. **That Admin policy is superseded.** Migration 015 grants implicit rights only to Active, Approved, unblocked Superadmins; Admins and Users require active explicit grants. Blocked accounts are denied even when grants exist.

`014_enforce_superadmin_user_rights_policy.sql` is historical. Keep Migration 015 unchanged. The prepared, forward-only Migration 016 implements the final matrix: both actor and target must be Active, Approved, and unblocked; Superadmins may manage eligible Superadmin, Admin, or User targets; Admins may manage eligible Users only; User actors are denied. Only eligible Superadmins receive implicit rights. Migration 016 checks that `app_user.id`, `user_permission.user_id`, and `granted_by` consistently use UUID or BIGINT, while `right_id` is BIGINT, and generates the matching RPC signature. It updates the trigger/view, sets a fixed-search-path `SECURITY DEFINER` RPC owned by `postgres`, and revokes direct `service_role` writes to `user_permission`, retaining SELECT and RPC EXECUTE. It fails closed for mismatched columns, view ID types, missing expected trigger, or duplicate target permission rows. The disposable CI baseline exercises BIGINT only; it does not prove compatibility with Production.

Supplied Production findings report UUID account/grantor IDs and the UUID RPC signature, owner `postgres`, `SECURITY DEFINER`, and `search_path = pg_catalog, public`. They also report no `public.schema_migrations`. The migration runner creates that table when absent and would process historical files as pending. Do not run it against a shared or Production database until the DBA confirms the authoritative migration history, complete schema, dependencies, and a safe baseline/adoption plan.

`db/verification/user_management_verification.sql` includes disposable-database checks for dashboard RLS, effective-rights behavior, and the final Admin/Superadmin write matrix. `db/verification/effective-rights-consistency.test.mjs` verifies eligible and ineligible actor/target combinations and service-role restrictions on the disposable PostgreSQL 16 BIGINT baseline.
