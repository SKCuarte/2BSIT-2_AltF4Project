# Migrations

Add forward-only PostgreSQL migrations here as `NNN_description.sql` (for example, `001_create_users.sql`).
Files are applied in lexical filename order and each file plus its tracking row commits in one transaction.
Migrations `001` and `002` create and seed the HOPE base tables, `003` creates the role/rights catalogue,
`004` links profiles to Supabase Auth, `005` gates effective rights on application approval, `006` protects
user-management tables from direct API-role writes, and `007` creates protected password reset/setup tokens.
Migration `017` adds the approval notification outbox and setup-token tables; `018` adds recoverable setup-
token redemption around the external Supabase Auth password update; `024` extends that same outbox to
rejection notices, snapshots registered recipients, and allows unverified manual registrations to be approved
using the email setup link as the verification step.

Migration `001_hope_base_structure.sql` protects employee, department, and job rows with
`RESTRICT` foreign keys from `JOBHISTORY` and `SALES`; inactive history remains a
reference and must not be physically removed. Setting these parent records to `Inactive`
does not delete or rewrite their children. Migration `003_user_management.sql` separately
keeps `app_user.employee_id` optional with `ON DELETE SET NULL`, without weakening the
`JOBHISTORY` or `SALES` restrictions. Run
`db/verification/employee_department_job_delete_verification.sql` to verify these rules
using disposable fixtures that are rolled back. No new schema migration is needed
because the existing forward migrations already enforce the required behavior.

Migration `001_hope_base_structure.sql` also gives both `SALESDETAIL.sale_id` and
`PAYMENT.sale_id` `ON DELETE RESTRICT` references to `SALES.sale_id`. Child status
does not change those references: inactive detail and payment rows remain history and
still block physical sale deletion. Setting the sale to `Inactive` preserves its linked
rows. Run `db/verification/sales_child_delete_verification.sql` to verify these rules
with rollback-only fixtures. No schema migration is needed because the current
Development schema and migration chain already enforce them.

Migration `058_sales_soft_delete_with_children.sql` allows a Sales header to be
deactivated or restored without changing or deleting its Sale Details or Payments.
It also corrects the Sales RPC actor-id local types to match the `BIGINT` application
user IDs. The existing status-sync, stamp, audit, hard-delete, authorization, and
inactive-parent guards remain in force. Run
`db/verification/sales_soft_delete_restore_verification.sql` in CI to verify
server-side rights, actor stamps and audit events, child preservation, blocked detail
changes under an inactive Sale, and the hard-delete protections. The script rolls back
all fixtures.

Migration `003_user_management.sql` already defines `app_user.employee_id` as the
canonical optional one-to-one employee link: it is nullable, references
`public."EMPLOYEE"(employee_id)`, and is unique across `app_user` rows. Migration 004's
`app_user.auth_user_id` remains a separate required unique FK to `auth.users(id)`.
`SALES.employee_id` is a separate salesperson relationship to `EMPLOYEE`; do not add an
`empno` column or use either identity as a substitute for `app_user.employee_id`.
`db/verification/app_user_employee_link_verification.sql` tests valid and NULL links,
foreign-key and uniqueness rejection, and confirms the existing status/stamp behavior
without changing or deleting persistent records. It runs in a transaction and rolls back
its disposable fixtures.

Migration `031_active_customer_product_views.sql` creates the active Customer and Product views and
lookup indexes. Migration `032_active_view_role_permissions.sql` applies the approved-role and module-right
access rules to those views, denies direct table access to `anon` and `authenticated`, and preserves
server-only `service_role` reads. Migration `056_active_views_and_auth_token_guard.sql` removes
`anon` access to both views, requires eligible authenticated accounts to hold the matching module
right, and hides status/stamp fields from regular Users. It also adds
`public.custom_access_token_hook(jsonb)`, which limits missing, ineligible, or first-setup accounts
to the `anon` database role. After applying migrations, enable the Supabase Dashboard setting
**Authentication → Hooks → Custom Access Token** and select `public.custom_access_token_hook`.
The database function is not active until this provider setting is enabled. The rollback-only
`db/verification/active_views_verification.sql` checks anonymous denial, module authorization,
role-specific metadata visibility, and the token-hook result for eligible, pending, blocked,
rejected, inactive, first-setup, and missing-profile accounts, including rejection of an
elevated incoming role claim.

The custom access-token hook restricts database/API role claims; it does not prevent an Auth user
from changing their own password through Supabase Auth. First-setup accounts remain in the `anon`
role until the trusted setup flow clears `must_change_password`. If policy requires password
credentials themselves to remain unchanged before approval, that requires a separately reviewed
onboarding redesign and provider-specific validation.

Migration `035_employee_current_job_as_of.sql` creates
`public.employee_current_job(p_as_of_date DATE DEFAULT CURRENT_DATE)`. Call it with a
`SELECT * FROM public.employee_current_job(DATE '2026-12-08')` for an explicit date,
or call `SELECT * FROM public.employee_current_job()` to use `CURRENT_DATE`. It returns
active employees as of that date and chooses the latest active job-history row on or after
the employee's hire date and on or before that date, requiring an active job and a non-NULL,
active department. Inactive employee records, employees not yet hired, and employees
separated before the requested date are excluded. Inactive job-history rows and rows with
inactive jobs or departments are ineligible, so an earlier eligible assignment can still
be returned. When eligible rows tie on effective date, the lowest job ID and then the
lowest department ID wins. Employees who are active on the requested date but have no
eligible history are included with NULL job title, department name, and effective date.
The function is security-invoker and executable only by `service_role`. Run
`db/verification/employee_current_job_verification.sql` to verify date boundaries, future
and inactive history, inactive catalog entries, the no-history result, and access.

Migration `043_sales_line_amounts.sql` updates `public.get_product_price_as_of` so
historical prices remain resolvable for currently inactive products, then creates the
`public.sales_line_amounts` view. The `SECURITY DEFINER` helper is executable only by
`service_role` because it can read inactive price history. The view returns each line
with its effective price, derived amount, sale total, and sale/line/product/price-history
statuses. It returns all
lines for report-level visibility rules, but `sale_total` includes only Active sales-detail
rows; it is NULL when any Active line lacks a resolved price and zero when there are no
Active lines. `unresolved_price_line_count` counts only unresolved Active lines. Run
`db/verification/sales_line_amounts_verification.sql` to verify historical and inactive
prices, multiple sale lines, and missing applicable prices.

Migration `044_sale_payment_balances.sql` creates the server-only
`public.sale_payment_balances` view. It returns one row per sale, rounds the derived
sale total, active payments, and balance to two decimals, preserves overpayments as
negative balances, and includes each linked payment's status in `linked_payments`.
The view returns NULL for a balance when sale pricing or an Active payment amount is
unresolved. Sales with no lines have a zero sale total. It excludes payments with a
NULL `sale_id`; consumers can identify unapplied payments with:
`SELECT payment_id, payment_date, payment_amount, status FROM public."PAYMENT" WHERE sale_id IS NULL;`
Run `db/verification/sale_payment_balances_verification.sql` to verify unpaid,
partially paid, fully paid, overpaid, inactive, and unlinked payment cases and access.

Migration `045_report_queries.sql` adds the authorized read-only report functions:
`report_employee_master_list`, `report_active_employees`, `report_all_employees`,
`report_employee_job_history`, `report_top_customers`, `report_top_products`, and
`report_top_sales`. Every function accepts the authenticated account's `app_user.id`
and checks its matching `REPORT_*` right server-side; only `service_role` can execute
them. The master list and all-employees report require `REPORT_ALL_EMPLOYEES`. Current
job/department fields use `employee_current_job` as of the requested date. Top-report
dates are inclusive and N must be positive; ties are broken by stable IDs. Top Customer
and Top Sales calls fail if an included Active detail has no applicable price, rather
than ranking an incomplete total. Run
`db/verification/report_queries_verification.sql` to verify report access, employee
history, date boundaries, Top N, ties, statuses, and employees without history.

Migration `046_audit_log_query.sql` adds the read-only
`public.audit_log_query` server function and the `AUDIT_LOG_VIEW` right. It requires an
already-provisioned `public.audit_log`; it does not create or alter audit objects or
logging triggers. The migration verifies the actual single-column BIGINT primary key.
The approved Development schema uses `id`, `app_user`, and `occurred_at`; the separate
CI professor fixture uses `audit_id`, `action_by`, and `action_at`. The function
explicitly maps each supported schema and fails on any other shape rather than treating
the identifiers as interchangeable.

The base migration chain does not create the approved Development `audit_log` table or
its logging triggers. `db/verification/ci_professor_schema.sql` supplies a different,
CI-only lowercase professor schema and audit fixture so migrations and verification can
run in isolation; it is not a Development schema migration. A clean rebuild using that
fixture verifies the tracked code against the fixture, not the live Development audit
DDL or logging behavior. Track any missing audit schema/logging as a separate DBA review;
do not add or alter audit objects in this query/rebuild task.

The function accepts optional, parameterized start/end dates, table, action, and actor
filters. Date bounds are inclusive calendar dates in `Asia/Kuala_Lumpur`; NULL means
unbounded. Results are ordered by the actual timestamp descending, then the actual
primary key descending. It returns only the audit identifier, timestamp, entity,
action, actor, and record key; before/after JSON is intentionally omitted because it
may contain sensitive values. Development actions are `CREATED`, `EDITED`, `DELETED`,
and `RESTORED`; the CI professor fixture has its separate `ADD`, `EDIT`, `DELETE`, and
`RESTORE` action values. Only `service_role` can execute the function, and the function
checks the supplied authenticated `app_user.id` against `v_user_effective_rights`.
Direct table access is revoked from API roles, including `service_role`; the migration
does not create user permission or module-access grants. Eligible Admins and
Superadmins receive the active right implicitly under the existing effective-rights
policy; Users require an explicit grant. The permission RPC's selection bound now
tracks the active catalogue size so a complete rights selection remains valid.
Run `db/verification/audit_log_query_verification.sql` to verify both supported
identifier mappings, each filter, combinations, empty results, inclusive date
boundaries, deterministic ordering, authorization, and rollback of disposable fixtures.

Migration `038_jobhistory_active_effective_date.sql` adds the partial unique index
`uq_jobhistory_active_employee_effective_date`, enforcing at most one Active
`JOBHISTORY` row per employee and effective date. It does not change the existing primary
key, which continues to reject repeated `(employee_id, job_id, effective_date)` tuples
regardless of status. Inactive rows are retained and are excluded from the new index; a
different job may therefore be made active on an inactive row's date. Different employees
may also have active rows on the same date.

Before creating the index, the migration reports any pre-existing conflicts and aborts
without changing rows or adding the index. To inspect conflicts, use:

```sql
SELECT employee_id, effective_date, array_agg(job_id ORDER BY job_id) AS active_job_ids
FROM public."JOBHISTORY"
WHERE status = 'Active'
GROUP BY employee_id, effective_date
HAVING COUNT(*) > 1
ORDER BY employee_id, effective_date;
```

Do not delete rows or silently change job/date keys. The DBA must review each conflict
with the data owner, obtain an approved disposition, and only then mark superseded records
Inactive with an accurate stamp, preserving the original history rows. Rerun the conflict
query and apply the migration only after no conflicting Active groups remain. The CI
baseline contains no such conflicts. `db/verification/jobhistory_active_effective_date_verification.sql`
checks duplicate rejection, different-employee allowance, inactive-date reuse, and the
unchanged primary-key behavior inside a rolled-back transaction.

Migration `047_jobhistory_management.sql` adds the guarded Job History management RPC
for the lowercase professor `public.jobhistory` schema; it does not change the separate
uppercase `public."JOBHISTORY"` implementation. It reuses the existing audit, stamp,
and hard-delete triggers, keeps records through `is_deleted`, restricts restore to
Admin/Superadmin, and requires the existing HR rights for ordinary Users. A partial
unique index prevents two active rows for one employee and effective date while
preserving historical rows. The migration preflights the existing schema, foreign keys,
triggers, permissions, and conflicting data before adding the index. The rollback-only
`db/verification/jobhistory_management_verification.sql` runs in the isolated CI database
and verifies mutations, authorization, duplicate protection, actor stamps, and audit rows.

Migration `048_lock_down_lowercase_hr_tables.sql` enables RLS and removes direct
`PUBLIC`, `anon`, and `authenticated` table privileges from the lowercase Employee,
Department, Job, and Job History tables. It explicitly preserves `service_role` table
access and adds no RLS policies. Application access continues through server-side APIs
using the service-role client. The rollback-only
`db/verification/lowercase_hr_rls_verification.sql` checks RLS, table privileges, and
existing HR function execute grants in the isolated CI database; existing Employee,
Department, Job, and Job History verification scripts exercise their RPC operations.

The effective-rights migrations originally proposed in #107 are present on main. Migration `021` grants
eligible Admins implicit active rights, so `032_active_view_role_permissions.sql` uses the current
`v_user_effective_rights` policy for Customer access and the verification covers implicit Admin access.
Migrations `016` through `030` are occupied, so #115 uses `031` and `032` rather than renumbering
existing migrations. Apply migrations in lexical filename order and rerun CI after syncing with main.

Never change or remove an applied migration. Add a new numbered migration instead. Do not put `BEGIN` or `COMMIT` inside migration files; the runner owns the transaction. Audit logging objects are excluded here and reserved for Task 6.

`020_admin_rights_and_role_transition.sql` depends on migrations 016 and 019.
It permits Superadmins to manage eligible Admin and User rights, and Admins to
manage eligible User rights. A role-change trigger revokes active permissions
before User/Admin transitions in the same transaction. Previously inactive
rows keep their stamps; newly revoked rows receive a new stamp. The new RPCs
require `app_user.role_id` and UUID or BIGINT IDs. They have not been executed
or database-tested; DBA review must
cover existing Admin grants, actor/target locking, rollback, trigger ordering,
privileges, and migration compatibility before any deployment.

Before rollout, a DBA must inventory existing Admin permission rows, including
active and inactive status, right and module, last grantor/time, latest stamp,
and account eligibility. Compare the inventory with approved role-specific
access requirements and investigate uncertain provenance: an old User grant
cannot be identified reliably from the current row alone. Obtain an authorized
decision for each grant, then plan and verify any necessary changes using the
guarded permission RPC. Do not automatically retain or revoke grants. Review
the effect of active grants on transitions and on any consumers of the
effective-rights view. Record the approved plan and rollback approach
before applying changes. No reconciliation is performed by migration 020.

Permission revocation retains the row and its most recent grantor/time, but
updates the stamp to the latest revocation; restoration updates the grantor,
time, and stamp. Earlier grant/revoke cycles cannot be reconstructed from
these fields alone. Full audit history requires a separately reviewed audit
mechanism; do not assume one exists.

`004_supabase_auth_profiles.sql` requires `public.app_user` and any existing `public.profiles` table to be empty before it adds the required Auth UUID FK and removes legacy password columns. It aborts before changing the schema when either table contains rows. Reconcile existing profiles with Supabase Auth through a separately reviewed backfill plan; never copy password hashes into `auth.users` or bypass the guard. Registration APIs should write to `app_user` by `auth_user_id`; delete an unlinked Auth account if its profile insert fails.

`006_lock_down_user_management_api_access.sql` enables RLS on `app_user` and `user_permission`, revokes their direct privileges from `PUBLIC`, `anon`, and `authenticated`, and grants the server-only `service_role` the needed table/sequence access. Do not expose the service-role secret to clients.

`007_password_reset_token.sql` derives the foreign-key column type from `app_user.id` and supports both `bigint` (the Task 3 migration chain) and `uuid` (the existing main project) without changing account IDs. It stores only 32-byte SHA-256 digests, enables RLS, and grants direct access only to `service_role`. `used_at` is a nullable timestamp rather than a boolean because it records when the token was consumed. The partial unique index allows at most one Active, unused token per user and purpose; it intentionally omits an expiry-time predicate because `now()` is not immutable and expiry changes without a row update. Issuance must deactivate the user's previous Active unused token in the same transaction before inserting its replacement.

Password token lifetimes are application configuration, not schema defaults: use 24 hours for `set_password` and 30 minutes for `reset_password`. Generate at least 32 cryptographically random bytes, encode them URL-safe, show/send the raw token only once, and store only its SHA-256 digest as 32 bytes. Email the link after the database transaction commits; in development, print it once to the console. Never log the raw token or its link. Use constant-time digest comparison in the application layer when comparing digest values; SQL equality is not a constant-time guarantee.

The current application uses Supabase Auth for password recovery; it does not consume this token table. For a future integration, validate a candidate digest with this query (bind `$1` as the 32-byte SHA-256 digest and `$2` as the requested purpose):

```sql
SELECT token.id, token.user_id, token.purpose
FROM public.password_reset_token AS token
JOIN public.app_user AS account ON account.id = token.user_id
WHERE token.token_hash = $1::BYTEA
	AND token.purpose = $2::TEXT
	AND token.used_at IS NULL
	AND token.expires_at > CURRENT_TIMESTAMP
	AND token.status = 'Active'
	AND account.status = 'Active'
	AND account.approval_status = 'Approved'
	AND account.is_blocked = FALSE
LIMIT 1;
```

Issue a new token in one server transaction. Bind `$1` to the app user ID, `$2` to the purpose, `$3` to the 32-byte digest, `$4` to the configured expiry timestamp, and `$5` to the optional client IP. The server must roll back if the account-lock query returns no row; commit before delivering the raw token.

```sql
BEGIN;
SELECT id
FROM public.app_user
WHERE id = $1
	AND status = 'Active'
	AND approval_status = 'Approved'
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

When a token is redeemed, update it conditionally in the same transaction as any database password operation: set `used_at = CURRENT_TIMESTAMP`, `status = 'Inactive'`, and a `USED system ...` stamp only when the token is still Active, unused, and unexpired and the account is still Active, Approved, and unblocked. A separate Supabase Auth API call cannot participate in that PostgreSQL transaction; design and test failure handling before enabling such an integration. Schedule this cleanup statement as a future team job; it removes expired and consumed rows:

```sql
DELETE FROM public.password_reset_token
WHERE expires_at <= CURRENT_TIMESTAMP OR used_at IS NOT NULL;
```

Run `db/verification/password_reset_token_verification.sql` only against the disposable local/test database with the documented `auth.users` stub. It creates valid, expired, used, blocked, inactive, pending, and rejected-user fixtures inside a transaction, reports each expected validity result, checks API-role access, and rolls everything back. Never run it against hosted Supabase Auth or Production.

`008_protect_last_superadmin.sql` adds triggers on `app_user` and `role` that reject any change leaving no active, unblocked, approved Superadmin (including `service_role` writes).

`011_require_verified_registration_email.sql` adds an email verification
timestamp and blocks transitions to Approved unless the linked Supabase Auth
email is confirmed and matches. Existing Pending accounts are not backfilled.
The migration grants its trigger owner SELECT only on `auth.users.id`, `email`,
and `email_confirmed_at`, the columns the trigger reads. Verify this grant,
Auth column availability and behavior in a disposable DEV database before
deployment. CI's Auth stub and approved-account fixtures include the matching
columns and verification timestamps. See `web/README.md` for the required
invitation template and Auth configuration.
Migration `024_registration_notification_outbox.sql` supersedes the
verified-before-approval requirement for new manual registrations. It retains
the Auth identity match check whenever `email_verified_at` is set, requires a
transactional approval outbox event and setup-token row before an unverified
account can become Approved, and marks the profile verified only after the
setup link's Auth email confirmation succeeds. New registration does not send
an Auth invitation.

`012_reserve_password_setup_eligibility.sql` prepares a fail-closed reservation
for password setup. Eligibility changes, profile deletion and truncation are
rejected while the relevant reservation exists. An uncertain Auth request
leaves the reservation in place without automatic expiry; an administrator must
confirm with the Auth operator that no update remains in flight before a
privileged DB operator removes it. This may indefinitely delay account
blocking. Functions, ownership, isolation, privileges and concurrent behavior
must be verified in a disposable DEV database before deployment.

`017_approval_notification_outbox.sql` adds a digest-only setup token and a
transactional approval-notification outbox. Migration 024 extends the same
outbox to registration rejection, snapshots the recipient email from
`app_user`, and makes both decision changes and their unique notification
events atomic. An unverified account can be approved only when the matching
setup token and event already exist in that transaction. The token table and outbox have RLS
enabled and no direct privileges for API roles, including `service_role`;
server code uses narrowly granted `SECURITY DEFINER` RPCs. Review the
`app_user` ID and role-column variants, `status`, `email_verified_at`,
`auth_user_id`, `is_blocked`, active User role, and migration-owner privileges
against the intended DEV schema before applying. This migration has not been
executed. DBA review is required before it is deployed to any shared database.

The application derives a high-entropy token from a CSPRNG event UUID and a
server-only HMAC key, then stores only its 32-byte SHA-256 digest. The HMAC key
must be at least 32 cryptographically random bytes and remain stable until
outstanding tokens expire or are consumed. Tokens expire 24 hours after issue;
an expired or near-expiry token (within five minutes) is rotated during a
retry claim. A regular retry reuses the same digest, so retrying does not
create multiple active tokens. The RPC row lock and
`password_setup_reservation` permit only one redemption winner.

SMTP delivery is separate from the approval transaction. It uses the web
application's generic SMTP configuration, not Supabase Auth's SMTP settings.
Failed delivery remains retryable through the authorized Superadmin route,
with exponential cooldowns from two minutes to six hours. Delivery is
at-least-once: a relay may accept a message while the application loses its
response, so duplicate email can occur; duplicate messages carry the same
single-use token. Auth password updates are not part of the database
transaction. Migration `018` claims the token and acquires the existing
eligibility reservation before calling Supabase Auth, but does not mark the
token used. The application marks it used and releases the reservation only
after Auth confirms success. If the Auth result is uncertain, the claim and
reservation remain without automatic expiry; a Superadmin retry is rejected
until an Auth operator confirms the outcome and a database owner performs
recovery.

For recovery, first have an Auth operator verify that no password-update
request remains in flight. As the database owner, identify the setup event and
reservation for the verified applicant without selecting or logging token
material:

```sql
SELECT token.event_id, token.redemption_reservation_id,
       token.redemption_started_at, token.used_at
FROM public.approval_setup_token AS token
JOIN public.app_user AS account ON account.id = token.app_user_id
WHERE account.auth_user_id = $1::UUID;
```

If Auth confirms the password update succeeded, finalize the redemption:

```sql
SELECT public.recover_approval_setup_redemption(
    $1::UUID, $2::UUID, TRUE
);
```

If Auth confirms the update did not succeed and no request remains in flight,
release the reservation without consuming the token:

```sql
SELECT public.recover_approval_setup_redemption(
    $1::UUID, $2::UUID, FALSE
);
```

The recovery RPC is intentionally unavailable to `service_role`, `anon`, and
`authenticated`; only its database owner/operator can invoke it. A still-valid
link can then be retried. If it expired, the authorized Superadmin can retry
the notification, which rotates the token digest before sending a replacement.
Never infer success or failure from a timeout alone or clear a reservation
without Auth confirmation.

In the disposable local database only, run
`db/verification/approval_notification_verification.sql` and
`node db/verification/approval_setup_concurrency.js` after applying all
migrations. The concurrency script has an explicit local-development database
guard and must never be pointed at hosted Supabase or Production.

Also run `db/verification/registration_notification_outbox_verification.sql`
and `node db/verification/registration_notification_concurrency.js` against
that disposable local database. These checks cover rejection events, recipient
snapshots, and independent concurrent claims for the shared approval/rejection
outbox.

`009_protect_dashboard_module_data.sql` enables RLS and revokes direct API-role
access to business tables and the effective-rights view. All module reads and
writes must go through server code that verifies the authenticated user's
module and action rights before using `service_role`. Apply this migration
before exposing the dashboard; it intentionally disables any direct Supabase
client access to those tables.

Historical context: the Admin implicit-rights behavior in migration 010 was
superseded by migrations 015 and 016.
`010_admin_implicit_effective_rights.sql` aligned the effective-rights view with
the dashboard: approved, active Admins and Superadmins have all active rights
implicitly; Users require active permission grants. Approval remains required
and blocked accounts must still be denied separately by the server.

`021_admin_implicit_effective_rights.sql` restores implicit active catalogue
rights for eligible Admins while retaining the eligibility checks from 016.
It changes the effective-rights view, not the permission history, RPC write
policy, or Sprint 1 restriction on Admin business-module data. That restriction
must be enforced by application authorization; migration 009 restricts direct
API-role table access. Implicit catalogue rights must not authorize
Superadmin-only actions, and future rights require review.

`022_superadmin_role_transitions.sql` extends the guarded role RPC to eligible
Superadmin promotions and demotions. It requires the enabled 008 last-Superadmin
guard and the 020 role-change trigger and RPC. All role transitions revoke
active explicit grants in the same transaction, retain inactive history, and
require an eligible Superadmin actor and READ COMMITTED isolation. Demotion of
the last eligible Superadmin remains blocked by 008.

`023_secure_role_editing.sql` permits an eligible Admin to confirm the User role
only for an eligible User; it does not permit an Admin to demote elevated
accounts. It rechecks actor and target under locks, locks the role catalogue
rows, and rejects eligibility-reducing last-Superadmin guard operations outside
READ COMMITTED. It also permits an eligible Superadmin to revoke unexpected
active explicit grants on a Superadmin target, without permitting new grants.

Migrations 020 through 023 have not been verified against the shared DEV database.
Before deployment, a DBA must review schema, existing view compatibility,
privileges, dependent consumers, grant history, and recovery procedures. The
runner applies all pending files in order in separate transactions. Do not apply
them to a shared database until approvals and schema verification are recorded.
Disposable CI results do not prove live Supabase schema or privileges.

Run
`db/verification/user_management_verification.sql` only in a disposable local
or test database with its documented Auth fixtures after applying migrations.
The verification checks module-table RLS and API-role privileges as well as
effective rights. It supports BIGINT or UUID application IDs with matching
permission IDs, BIGINT right IDs, the required `role_id` schema, and the
documented fixtures. It has not been database-tested with either variant and
does not establish compatibility with a live schema. Review role memberships,
other exposed views and functions,
and any existing policies separately in the target environment.
The script writes synthetic fixtures in a transaction; rollback does not undo
identity-sequence advances. Use a disposable database, never a shared one. Its
last-Superadmin assertions require no pre-existing eligible Superadmin, which
the script checks before creating fixtures.

`db/verification/role_change_concurrency.js` is run last in disposable CI. It
starts two concurrent self-demotions while the last-Superadmin advisory lock is
held, verifies exactly one succeeds and one is rejected, and checks that
non-READ-COMMITTED role changes fail closed. It requires a local database named
with `_dev` or `_development`, and retains its two synthetic role fixtures so
the test can be safely repeated; do not run it against a shared database.

The script checks database view behavior and database privileges; it does not
establish that `hasRight` agrees with the view or verify live Supabase API
access. Compare both for User, Admin and Superadmin with active/inactive grants,
rights and modules in a representative Development project, and exercise
direct authenticated and anonymous access separately. Migration `009` grants
all table privileges to `service_role`; the team must review and narrow these
privileges in a forward-only migration after confirming server requirements.
Revoking write or administrative privileges can break existing server jobs or
other service-role consumers even if this dashboard currently only reads counts;
inventory and test those consumers before changing grants.

Before deciding whether `010` can replace a target view, inspect the target's
actual signature and definition using read-only queries:

```sql
SELECT attnum, attname, format_type(atttypid, atttypmod) AS data_type
FROM pg_attribute
WHERE attrelid = to_regclass('public.v_user_effective_rights')
  AND attnum > 0 AND NOT attisdropped
ORDER BY attnum;
SELECT pg_get_viewdef(to_regclass('public.v_user_effective_rights'), true);
```

Compare all existing columns, types, view options, grants, dependants, and
consumer expectations with `010`. PostgreSQL rejects incompatible changes to
existing column names, order or types. If incompatible, review a versioned view
and consumer migration rather than dropping the view and its dependants.

For a disposable local PostgreSQL database only, provision the Auth stub in
`db/README.md`, apply migrations in order, then run:

```powershell
psql -h localhost -U hope_app -d hope_dev -v ON_ERROR_STOP=1 -f db/verification/user_management_verification.sql
```

Expected: every catalogue row reports `passed = true`, the assertion blocks
complete without errors, and the fixture transaction ends with `ROLLBACK`.
The checks cover approved, pending, rejected, inactive and blocked accounts,
active and inactive grants, rights and modules, and API-role table privileges.
The current view denies effective rights for a blocked account even if its
grant remains active; server authorization must also reject the account.
Also check inherited role memberships, alternate views and functions, RLS
policies, sequences and existing foreign-key/audit triggers in the target test
environment. These checks do not prove direct Supabase access is restricted
until run against a representative database.

Migrations are forward-only. If an applied migration needs correction, use a
reviewed follow-up migration; recreating a disposable test database is the
development recovery option, not a production rollback procedure.

Migration `049_sales_header_create.sql` adds the server-only Sales header RPC. It
validates the authenticated account and `SALES_ADD` permission, rechecks that the
selected Customer and Employee are active, then uses the existing transaction-number,
stamp, and audit triggers. Only `service_role` can execute the function.
The CI-only professor schema provides a test generator and sequence for this
pre-existing transaction-number prerequisite; migration 049 does not create or
replace those production objects.
Migration `050_sales_detail_crud.sql` adds the actor-aware
`public.manage_sales_detail` RPC for adding, editing, and soft-deleting Sales
Details. It validates the matching existing Sales permission, active Sale and
Product, positive quantity, and applicable Price History on or before the
Sale date. Unit prices and totals are derived server-side. Existing stamp and
audit triggers record the authenticated actor.

Migration `051_sales_header_crud.sql` adds the actor-aware
`public.manage_sales_header` RPC for editing and soft-deleting Sales headers.
It validates the existing `EDIT_SALE` or `DELETE_SALE` permission and requires
active Customer and Employee records for edits. Existing stamp and audit
triggers are preserved. Only `service_role` can execute these functions.
Do not execute these migrations against Supabase MAIN without explicit approval.
