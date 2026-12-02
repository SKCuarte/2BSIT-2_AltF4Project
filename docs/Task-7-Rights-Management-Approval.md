# Task 7 — Rights Management Policy Correction

**Branch:** `feature/S1-DEV-07-rights-management`  
**Policy confirmation:** The Scrum Master confirmed that this is the intended Product Owner authorization matrix. This confirms policy intent only; it does not prove that the implementation is complete or that any migration has been applied.
**Safety:** Do not execute or deploy migrations until the DBA confirms the target database's migration ledger and schema compatibility. No production SQL or data change is authorized by this package.

## Explicit policy correction

The previous policy granting implicit rights to Admins is superseded. **Only eligible Superadmins receive implicit access to all active modules and rights. Admins require explicit active grants, as do Users.** Both actor and target must be Active, Approved, and unblocked. Eligible Superadmins may grant or revoke rights for eligible Superadmins, Admins, and Users; eligible Admins may do so only for eligible Users. Users cannot grant or revoke rights.

## Corrected policy

| Policy decision | Corrected rule |
| --- | --- |
| Admin grants and revokes | Allowed only for an eligible Active, Approved, unblocked Admin acting on an eligible Active, Approved, unblocked User. |
| Superadmin grants and revokes | Allowed for any eligible Active, Approved, unblocked Superadmin acting on an eligible Superadmin, Admin, or User. |
| Assignment targets | Eligible target roles are Superadmin, Admin, and User. Pending, Rejected, Inactive, and Blocked actors or targets are denied. |
| Dashboard access | Only eligible Superadmins receive active catalogue rights implicitly. Admins and Users require active explicit grants; Pending, Rejected, Inactive, and Blocked accounts remain denied. |
| Registration approvals | Separate from module-right assignment. This matrix does not change the pending-registration approvals endpoint or its authorization rules. |

## Code currently prepared

- The authenticated `GET /api/admin/users/[id]/rights` route loads the active catalogue and assigned Active rows.
- The `POST` route validates a bounded, duplicate-free right-ID list and enforces the full actor/target matrix; the server resolves actor identity from Supabase Auth.
- Migration 015 remains unchanged. The prepared forward-only Migration 016 checks that ID columns consistently use UUID or BIGINT (with BIGINT `right_id`) and generates the matching RPC signature. It applies the final actor/target matrix, uses a fixed-search-path `SECURITY DEFINER` RPC, and removes direct `service_role` write access to `user_permission`. Its UUID path matches the supplied Production ID types, but this is not evidence that the migration chain, view dependencies, trigger, or permissions match Production.
- A pure planner computes grant and soft-revoke differences and rejects duplicate Active assignments. A separate local-selection helper powers the module/global draft controls. Neither helper writes to the database.
- The repository workflow is configured to test migrations against a disposable PostgreSQL 16 database. Workflow configuration is not evidence that a run completed, that a shared database has the migrations, or that the reported live UUID/audit schema is compatible.

## DB Admin review required

Review the non-executable [Task 7 transaction proposal](../db/proposals/task7_rights_management_atomic_proposal.sql) and confirm:

- The live `audit_log` column names, data types, required fields, defaults, and insert constraints.
- The exact `audit_user()` invocation and transaction-local actor context for this RPC.
- No existing permission trigger also creates the same audit row. The proposed design uses one explicit audit insert in the permission transaction, not both a trigger and an explicit insert.
- Which privileges will prevent direct `service_role` permission writes from bypassing the authorized RPC, while preserving required reads.
- Whether Migration 015 or any draft of Migration 016 was applied, including checksums and application times. Supplied Production findings say `public.schema_migrations` does not exist; identify the authoritative deployment record and do not infer applied state from Git.
- The migration runner creates `public.schema_migrations` when absent and would then process historical migrations as pending. Do not run it against Production or a shared database until the DBA has approved a baseline/adoption strategy that prevents replay of historical migrations.
- The live `user_permission` duplicate-row and concurrency handling plan. The proposed RPC fails closed if a target has duplicate `(user_id, right_id)` rows; existing duplicates must be identified and reconciled without deleting history.
- Whether a partial unique index on `(user_id, right_id) WHERE status = 'Active'` is compatible with the live schema, and the audited cleanup needed before creating it.
- Whether a `manage_user_permissions` RPC exists in the live database, including its exact definition, owner, security mode, search path, and execute grants. Do not rely on it until the DB Admin verifies it.
- The approved forward-only migration and verification plan after the Development project is ready.

### Confirmed audit ID handling

Supabase inspection supplied for this task confirms:

- `audit_log.id` is `GENERATED BY DEFAULT AS IDENTITY` with its own associated sequence.
- `audit_log.audit_id` is `GENERATED ALWAYS AS IDENTITY`, its own associated sequence, and the canonical primary key.
- Omit **both** `id` and `audit_id` from each audit insert. Let their existing identity definitions generate values; do not assume the values match or create/alter sequences.
- `user_permission` currently has no audit trigger. Choose either the explicit audit insert in the same transaction or a reviewed trigger, never both.
- `audit_user()` checks transaction-local `app.current_user`, then `app.username`, then falls back to `system`.

The identity behavior is confirmed; required audit payload columns and the complete insertion behavior still need DB Admin review.

## Schema drift to reconcile

The reported live schema and repository migrations differ:

1. Supplied Production findings confirm `app_user.id`, `user_permission.user_id`, and `user_permission.granted_by` are UUID, while `user_permission.right_id` is BIGINT. [Migration 003](../db/migrations/003_user_management.sql) defines BIGINT account IDs and a composite primary key for `user_permission`; Migration 015 also uses BIGINT actor and target IDs. Keep Migration 015 unchanged. Migration 016 has a guarded UUID/BIGINT implementation, but it does not reconcile the rest of the historical schema.
2. Live `user_permission` has no unique constraint. Do not assume the migration's uniqueness guarantees apply to the live database.
3. Live `audit_log` has two identity columns as described above.
4. The supplied DB Admin note refers to a migration 008 that defines `audit_log.id` as `GENERATED ALWAYS`. However, the currently tracked [008_protect_last_superadmin.sql](../db/migrations/008_protect_last_superadmin.sql) does not define `audit_log`; it contains last-Superadmin protection. The DB Admin should identify the exact migration file/version being compared before reconciliation.

Do not apply the repository baseline blindly to a hosted project. Before any database command, the DBA must confirm the complete relevant column definitions, role/catalogue schema, trigger attachment and definition, function overloads/owner/security/search path/grants, dependent views, duplicate permission rows, and migration history. Use a fresh, separate Development project and a reviewed schema plan. No migration was executed as part of this work.

## Separate Development Supabase project

Create and configure a dedicated project before database integration testing:

1. **Project Owner / DB Admin:** create a new Supabase project in the approved organization, clearly named for Development. Use a fresh project/database, separate credentials and access controls, and synthetic test users/data only. Never copy Production records or reuse Production secrets.
2. Record the new project's project reference and URL. Store the database password and server credentials in the team's approved secret manager; do not paste them in chat or commit them.
3. In `web/.env.local`, configure the Development project's:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` — server-only; never add a `NEXT_PUBLIC_` prefix or expose it to client code.
4. For the database CLI, configure the root `.env` with `DB_ENV=development`, a Development-only database host/port/name/user/password, and `DB_SSL=true` when using the hosted database. Keep credentials local; `.env` files are git-ignored.
5. Configure Supabase Auth for local app testing with the approved `http://localhost:3000` site/redirect URLs and Development-only test accounts. Do not add Production OAuth secrets or callbacks unless separately approved.
6. **Before running migrations**, have the DB Admin compare the new project's schema with the repository chain and this proposal, resolve the drift above, and approve a forward-only plan. Then use `npm run db:status` to inspect state. Run `npm run db:migrate` only after explicit review and approval.
7. Do not run `npm run db:reset` against the hosted project; the repository guide says not to point reset at hosted databases. Never use Production as a test environment.

Repository setup references: [database setup guide](../db/README.md), [application configuration](../README.md#web-registration-setup), and [root environment template](../.env.example). The local `hope_dev` instructions are for local PostgreSQL and are not a substitute for the separate hosted Development Supabase project.

## Verification required after approval

On the isolated Development project, verify:

- Approved actor/target/right policy is enforced on the server for grant and revoke requests.
- A grant or revoke and its single audit row commit together; an audit failure rolls back the permission change.
- Revocation changes `status` to `Inactive`; no permission history is deleted.
- Concurrent grants do not create duplicate Active assignments; existing duplicates fail safely pending reviewed cleanup.
- The audit row contains actor, target user, right, action (`GRANTED`/`REVOKED`), and timestamp; both identity columns are omitted.
- API, authorization, duplicate/concurrency, and audit tests pass, followed by TypeScript and lint checks.

## Current approval state

- **Earlier policy statement:** Admin implicit rights and User-only permission targets — superseded by this correction.
- **Product Owner policy intent:** Confirmed by the Scrum Master; this is not confirmation of implementation or deployment.
- **Repository implementation:** The application policy, database migration sources, tests, and mockup express the matrix; review and validation remain necessary.
- **Migration application status:** Unverified. Supplied Production findings report no `public.schema_migrations`; the DBA must identify authoritative deployment history before any rollout. No migration was executed as part of this work.
- **DB Admin:** audit identity generation is confirmed; audit payload/schema details, migration 008 reference, and proposed transaction still require review.
- **Development Supabase:** not yet available/configured.
- **Production:** no writes or migrations; none authorized by this package.
