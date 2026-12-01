# User-Management Database Design

## Proposed Tables

| Table | Key and relationships | Purpose and behavior |
|---|---|---|
| `role` | Identity primary key; unique name | Seeds Superadmin, Admin, and User. New accounts default to User. |
| `app_user` | BIGINT identity PK; required unique `auth_user_id` UUID FK to Supabase Auth; unique lowercase email; role FK; optional unique employee FK | Application profile, approval/block state, and latest stamp. Supabase Auth owns credentials. |
| `module` | Identity primary key; unique code, name, and sort order | Seeds the five permission modules. |
| `rights` | Identity primary key; unique code; module FK | Seeds the 36 checkbox rights and their UI labels. |
| `user_permission` | Composite primary key `(user_id, right_id)`; user, right, and grantor FKs | Stores explicit grants. Revoke/restore updates status on the same row. |

## ERD Fragment

```mermaid
erDiagram
    AUTH_USERS ||--|| APP_USER : authenticates
    ROLE ||--o{ APP_USER : assigns
    EMPLOYEE o|--o| APP_USER : optional_login_link
    MODULE ||--o{ RIGHTS : contains
    APP_USER ||--o{ USER_PERMISSION : receives
    RIGHTS ||--o{ USER_PERMISSION : grants
    APP_USER ||--o{ USER_PERMISSION : granted_by
    EMPLOYEE ||--o{ SALES : salesperson
```

`auth.users.id` is the Supabase Auth identity linked by `app_user.auth_user_id`; `app_user.id` remains the BIGINT application key. Passwords and reset tokens are managed only by Supabase Auth and are not stored in `app_user`. `approval_status` defaults to `Pending` and allows `Pending`, `Approved`, or `Rejected`; the registration API should create profiles as Pending, `v_user_effective_rights.granted` remains false until approval is Approved, and the server must check approval before granting application access. The stored role name remains exactly `User` (capital U) for new registrations.

Migration 004 requires `public.app_user` and any existing `public.profiles` table to be empty. It checks both before adding the NOT NULL Auth FK or dropping `password_hash` and `must_set_password`; the migration runner wraps it in a transaction. If either check fails, no schema changes commit. For existing accounts, stop and prepare a reviewed mapping to `auth.users.id`; migrate credentials through Supabase Auth invitation/password-reset flows rather than copying old hashes. Do not bypass the guard or drop credential columns manually.

The registration endpoints create or find `app_user` by `auth_user_id`; they must not write to a separate `profiles` table. If email-profile creation fails after an invitation, remove the newly invited Auth user. For Google, remove an unlinked Auth user when the registration endpoint cannot create its app_user profile. Merge the schema PR before deploying the endpoint PR.

`SALES.employee_id` (called `empNo` in the legacy guide/script) identifies the salesperson for a transaction. It is not the login identity. `app_user.employee_id` is an optional one-to-one link for staff who have an ERP login; it may be NULL for administrators or other accounts without an employee record. A future audit actor should identify `app_user`, not infer identity from the salesperson on a sale.

## Authorization and Soft Delete

- New `app_user` rows receive the active `User` role if `role_id` is omitted. Email is trimmed and lowercased before storage; the unique constraint therefore gives case-insensitive uniqueness.
- Supabase Auth validates credentials and manages password/reset lifecycles. `app_user` contains no password or reset-token fields.
- New application profiles default to `approval_status = 'Pending'`; registration endpoints should not grant application access until the state becomes `Approved`.
- A blocked account keeps its permission rows but remains denied. Both the effective-rights view and server authorization deny blocked accounts even if active grants exist.
- Only an active, approved, unblocked Superadmin has every active catalogue right implicitly. Do not insert `user_permission` rows for Superadmin.
- Admins and Users require active explicit permission grants. Pending, Rejected, Inactive, and Blocked accounts are denied; a Blocked account remains denied even if it has active grants.
- Only an Active, Approved, unblocked Superadmin with the Active Superadmin role may grant or revoke rights. Targets must have the Active Admin or User role and be Active, Approved, and unblocked. The authenticated server resolves the actor from Supabase Auth; the server-only RPC sets transaction-local `app.user_id`, and the trigger independently checks the actor and target before allowing changes. Physical deletes remain rejected.
- Migration 006 enables RLS and revokes all direct table privileges on `app_user` and `user_permission` from `PUBLIC`, `anon`, and `authenticated`. Trusted server routes use `service_role`, which bypasses RLS; keep its secret key server-only. No public client role may update profile, approval, blocked, or permission fields directly.
- Unticking a permission sets its status to Inactive; ticking it again updates the same `(user_id, right_id)` row to Active. The stamp records only the latest operation, so earlier grant/revoke cycles are lost. A separate audit log in Task 6 is required for full history.

## Rights Management implementation status

The User Management rights dialog lets an active Superadmin edit assignments for Active, Approved, unblocked Admin and User accounts; Admins may view eligible User assignments but cannot change them. The server verifies the actor and eligible target before calling `manage_user_permissions`; Migration 015 defines that RPC for the repository's BIGINT schema and keeps the database trigger as an independent authorization check. The UI role gate is presentation only and is not the security boundary.

The corrected authorization policy is defined in Migration 015 and is verified against the repository migration chain in its disposable PostgreSQL 16 CI database. This does not authorize applying Migration 015 to a live schema. The reported live `app_user` and `user_permission.user_id` identifiers are UUID, and its audit schema differs from the repository baseline; DB Admin review and an explicitly authorized schema-reconciliation plan are still required before any shared or Production change. Migration 015 does not write audit_log records.

The earlier UI mockup and Task 7 policy granted Admins implicit rights and restricted assignment targets to Users; those statements are superseded by the corrected Superadmin-only implicit access and eligible Admin/User target policy. The repository excludes the audit schema from its base migration, so live audit behavior must be verified with the DB Admin.

According to the supplied Supabase inspection, `audit_log.id` is `GENERATED BY DEFAULT AS IDENTITY` using `public.audit_log_id_seq`, while `audit_log.audit_id` is `GENERATED ALWAYS AS IDENTITY` using `public.audit_log_audit_id_seq`. Both sequences are associated with their columns; `audit_id` is the canonical primary key. Omit both columns from inserts and let their existing identities generate values; do not assume they match. The live `user_permission` table has no audit trigger. Existing `audit_user()` uses transaction-local `app.current_user`, then `app.username`, then `system`; permission changes therefore need an explicit audit insert or a reviewed trigger, but not both.

The review-only audit transaction outline is in [task7_rights_management_atomic_proposal.sql](../db/proposals/task7_rights_management_atomic_proposal.sql). It is documentation, not executable SQL. The corrected repository-baseline RPC is in Migration 015; separate audit reconciliation remains pending DB Admin review and must not be inferred from that migration.

See the [Task 7 policy correction](./Task-7-Rights-Management-Approval.md) for the superseded-policy notice, corrected rules, remaining DB Admin review checklist, schema-drift notes, and Development Supabase setup steps.

## Queries and Verification

After Supabase Auth identifies the caller, resolve their profile by `auth_user_id`, then query effective rights by the BIGINT `app_user.id` with:

```sql
SELECT module_code, module_name, right_code, granted, is_blocked, approval_status
FROM public.v_user_effective_rights
WHERE user_id = $1
ORDER BY module_code, right_code;
```

Inspect the seeded catalogue counts with:

```sql
SELECT module_name, rights_count
FROM public.v_rights_count_by_module
ORDER BY module_code;
```

Expected counts: Customer 3, Product 6, Human Resources 13, Sales 7, Reports 7; total 36. CI creates local `anon`, `authenticated`, and `service_role` stand-ins plus a minimal `auth.users` stub and three UUID fixtures before migration. To reproduce locally, follow the `Local Supabase Auth Stub` section in `db/README.md` using a disposable database. Do not create mock Auth identities in a shared or Production Supabase project. Then run `psql -v ON_ERROR_STOP=1 -f db/verification/user_management_verification.sql`; it prints the counts and rolls back its temporary app-user/permission checks. Any failed assertion exits non-zero.

The Task 3 migration is forward-only. To roll back during development, recreate the local development database with `npm run db:reset`, then rerun all migrations. Never drop these tables manually in a shared database.