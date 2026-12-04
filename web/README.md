This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Dashboard authorization

The dashboard reads the active role and grants from the database on the server.
Eligible Admins and Superadmins receive active catalogue rights implicitly;
Users require active explicit grants. During Sprint 1 all module entries are
visible to Admins, but business modules show only unavailable placeholders and
their data is denied by server authorization. Admins and Superadmins can open
User Management and decide verified pending User registrations. Only
Superadmins can open System Settings or monitor and retry approval emails.
Dashboard counts are queried only for accessible modules, never for Admins.
If a count is unavailable, the server log identifies its module, HTTP status and
error code. Check the target development database's schema and permissions without
sharing credentials; a null count is not treated as zero.
For an accessible CUSTOMER, PRODUCT, HR or SALES module, a returned count-query
error or null count displays "Unavailable" in that tile's statistic. HR queries
`EMPLOYEE`; the other modules query their namesake tables. Other successful
counts can still be displayed. This is a degraded display, not a resolution or
acceptance of the underlying schema issue; thrown request errors or access
verification failures are not covered by this fallback.

The repository baseline creates the case-sensitive `public."PRODUCT"` with a
`status` column; the dashboard requests its tables from the default public
schema. `PGRST205` means PostgREST cannot find the requested table in its schema
cache, not that it is a general permission error. It does not by itself identify
why the table is missing from the cache. Without the affected project's database
and PostgREST error details, the root cause cannot be established. Do not
silently switch to another table or relax grants. If the correct relation exists
and the cache is stale, a DB Admin can review the
[PostgREST cache reload procedure](https://docs.postgrest.org/en/stable/references/schema_cache.html#schema-cache-reloading)
for that Development project.

On an authorized Development database, this read-only query shows exact and
case-variant relation names, `status` columns, and `service_role` privileges:

```sql
WITH wanted(name) AS (
  VALUES ('CUSTOMER'), ('PRODUCT'), ('EMPLOYEE'), ('SALES')
), relations AS (
  SELECT n.nspname AS schema_name, c.relname, c.relkind,
         EXISTS (SELECT 1 FROM pg_attribute a
                 WHERE a.attrelid = c.oid AND a.attname = 'status'
                   AND a.attnum > 0 AND NOT a.attisdropped) AS has_status,
         has_schema_privilege('service_role', n.oid, 'USAGE') AS schema_usage,
         has_table_privilege('service_role', c.oid, 'SELECT') AS table_select
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
    AND n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
)
SELECT wanted.name AS requested_name, relations.*
FROM wanted LEFT JOIN relations ON lower(relations.relname) = lower(wanted.name)
ORDER BY wanted.name, relations.schema_name, relations.relname;
```

Check `SELECT to_regclass('public.schema_migrations');` separately; if it is
present, inspect `filename`, `checksum` and `applied_at` in that table. Missing
ledger entries do not alone prove tables were not created by another process.
The repository runner uses root `.env` database settings, which must be checked
against the web app's Supabase project without disclosing credentials. Check
these separately:

- **Relation existence:** Compare the query's schema and exact case-sensitive
  names, including `PRODUCT` versus `product`, and check `has_status`.
- **PostgreSQL privileges:** Review `schema_usage` and `table_select` for
  `service_role`; these checks alone do not establish API access or RLS behavior.
- **PostgREST schema exposure:** In Supabase API settings, verify that the
  intended project's requested schema is exposed. SQL existence and privileges
  do not prove exposure.
- **Schema cache state:** A correct relation and exposure do not prove the cache
  is fresh. If evidence indicates a stale cache, a DB Admin can review a
  Development-only cache reload and retry the actual API request.

Do not use these checks as authorization to change Production or apply migrations.

The module and settings pages are placeholders until their features are built.
Apply database migration `009_protect_dashboard_module_data.sql` before exposing
the dashboard to prevent bypassing these checks through Supabase's direct API.

Next.js Proxy checks the registered dashboard and API module paths, redirecting
denied page requests to `/no-access` and returning HTTP 403 for denied API
requests. It fails closed for unmapped nested routes and mutations. When adding
an operation, explicitly map its route and action in `routeRequirement` and
also call `requireRight(module, action)` in the server page, route handler or
server action before reading or changing data. Actions are the exact active
`rights.action` values, e.g. `requireRight("CUSTOMER", "ADD")`; omitting the
action checks module access only. Handle unavailable and unauthenticated
results separately from forbidden results. Existing administrator APIs retain
their own stricter authorization checks.
Protected administrator APIs also reject accounts that must set a new password;
password setup remains available through the authentication endpoints.
Sign-in, password setup and protected access require `app_user.status = 'Active'`.
If that column is missing, access verification fails rather than treating an
unknown account state as active. Confirm the target schema before deployment;
this is not evidence that the reported live schema contains the column.
Dashboard access reads the account and role without separate schema probes,
and fails closed if active catalogue or assignment results are incomplete.
These changes have not been benchmarked against a real Supabase project.

Rights Management allows eligible Admins to manage eligible Users and eligible
Superadmins to manage eligible Users and Admins. Superadmins can view eligible
Superadmin targets' implicit rights read-only; writes remain forbidden.
The Edit User form displays email and status read-only; existing status actions
remain separate. Eligible role changes use the protected RPC. When a role and
name are changed together, the name is saved first in a separate request; a
later role failure is reported as a partial update. Superadmin role transitions
require migrations 022 and 023; Admins can only confirm the User role through
the migration 023 RPC and cannot change elevated accounts. The guarded write and
role-change RPCs require migrations 019 and 020; writes fail closed until 020 is
deployed. Role changes revoke active grants in the
same transaction, retaining inactive permission rows and their latest stamps.
Migration 021 aligns the database effective-rights view with Admin implicit
rights; it does not enforce the temporary Sprint 1 business-data restriction.
Migrations 020 through 023 require DBA review and database verification. The
catalogue lacks a classification for
Superadmin-only rights, so review future catalogue additions before enabling them.

### Registration email verification

Manual and administrator-created registrations remain Pending until Supabase
verifies the invitation email.
No registration claim is issued to the browser submitting the address. The email
owner must open the invitation before an Admin or Superadmin can approve the request.
Configure and test these prerequisites in an authorized Development environment:

- Apply the reviewed `011_require_verified_registration_email.sql` migration
  before deploying this application version. Its trigger requires a migration
  owner that can read `auth.users.email` and `email_confirmed_at`. It has not
  been executed or verified against a target database.
- Configure `APP_BASE_URL` as the exact application HTTPS origin (local HTTP is
  allowed only for localhost), add `<APP_BASE_URL>/auth/verify-email` to the
  Supabase Auth redirect allowlist, and configure working Auth email delivery.
- The verification callback supports both the existing invitation fragment
  containing `access_token` and the token-hash form:
  `<a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}&amp;type=invite">Verify email</a>`.
  The server validates either token directly with Supabase Auth; do not add
  email addresses or user IDs to the link. Configure a short Auth email OTP
  expiry (for example one hour) and test expiry and single use in DEV. Avoid
  email link scanners that consume tokens.
- Existing pending registrations are not automatically trusted or backfilled:
  older flows marked addresses confirmed without proof. A DB Admin must plan
  safe re-invitation and verify ownership before approval. Previously issued
  registration claims no longer work. Failed invitations or a verified link
  whose profile could not be saved require administrator-assisted recovery;
  do not manually mark email addresses verified. Legacy anonymous-registration
  password activation is disabled because it previously auto-confirmed email;
  those users need a separately reviewed verification and migration process.

The callback posts the one-time token to the server for Supabase Auth
verification. A matching Pending profile is marked verified before a new
HttpOnly registration claim is issued; email verification never changes
`approval_status`. Only verified Pending User registrations appear in the
administrator approval queue, and approval and rejection independently reject
unverified profiles. Approval email delivery monitoring and retries remain
Superadmin-only. Do not copy tokens or service-role keys into logs,
screenshots, templates, or client configuration. Google registrations must have
an Auth-confirmed email. This does not resolve the separate
password-setup/eligibility race without the separately prepared reservation
migration `012_reserve_password_setup_eligibility.sql`. That migration and its
concurrency guarantees are unverified. An uncertain Auth update retains its
reservation without expiry, preventing eligibility changes, including blocking,
until an Auth operator confirms no update remains in flight and a privileged DB
operator performs reviewed recovery. Never clear a reservation merely because
of its age or a request timeout; escalate if Auth cannot confirm completion.

### Approval email and first-time password setup

Only a successful verified Pending-to-Approved database transition creates an
approval notification job. The same transaction stores one SHA-256 token
digest; the raw setup token is derived in application memory and is never
stored in the outbox or written to application logs. The link is valid for 24
hours, single-use, and delivered in the URL fragment so it is not sent in the
initial page request. Expired or near-expiry (within five minutes) delivery
retries replace the digest and issue a new link; ordinary delivery retries
reuse the existing link. A retry never repeats approval.

Configure these values in the web application's server-side environment (see
`.env.example`): `APP_BASE_URL`, `APPROVAL_SETUP_TOKEN_SECRET` (at least 32
cryptographically random bytes, kept stable while outstanding links exist),
`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`. Port
465 uses implicit TLS; other ports require STARTTLS. No SMTP provider or
credentials are bundled. Supabase Auth SMTP settings are separate and only
apply to invitation and recovery messages. Verify the selected application's
SMTP provider, sender authorization, recipient policy, quotas, and bounce
handling in DEV before enabling approvals. Delivery means the relay accepted
the message, not that it reached the inbox.

Delivery attempts use exponential cooldowns, starting at two minutes and
capped at six hours. A Superadmin can retry a due notification in User
Management; there is no public retry endpoint or automatic background worker.
If SMTP delivery is unavailable, the approved account remains approved and the
job stays retryable. Duplicate delivery is possible when a relay accepts a
message but the application loses the response; retries reuse the same
single-use token. Do not promise unlimited email delivery.

The application derives setup links using `APPROVAL_SETUP_TOKEN_SECRET`; keep
that secret unchanged until all outstanding setup tokens have expired or been
consumed. If it is changed early, retries of still-valid tokens fail closed
until the token expires and a Superadmin retries, which rotates it.

The application requires the approval token link for first-time password setup;
registration claims and ordinary authenticated sessions cannot authorize that
application endpoint.
The setup page validates the link before displaying the form and verifies it
again when submitted. Google OAuth remains
available after approval without password setup; Google users may use the
one-time link to add an application password as an optional sign-in method.
Legacy accounts without an approval setup token need administrator assistance;
they cannot use the older tokenless setup paths.

The application recovery endpoint checks account eligibility and rejects
accounts still requiring first-time setup. This does **not** enforce the same
rule at Supabase Auth: its URL and public client key are available to browsers,
and password-recovery requests are sent directly to Supabase. An invitation,
recovery, or Google session may allow its holder to call Supabase Auth's user
update endpoint directly, bypassing the application endpoint. The repository
does not establish whether the deployed provider rejects those updates for
Pending or first-setup accounts. Application login and dashboard checks still
deny ineligible accounts, but they do not prove the Auth password is unchanged.

Before asserting this requirement is enforced, an authorized operator should:

1. Review the DEV Auth email and OAuth configuration and determine which
   invitation, recovery, and Google flows can issue user sessions before approval.
2. With explicitly approved disposable DEV accounts, test direct Auth password
   updates using those sessions for Pending and approved-but-not-setup users,
   as well as approved users using normal recovery. Never use real accounts.
3. Determine whether the provider supports a fail-closed password-update
   control that checks current approval and first-setup state for direct Auth
   requests while preserving the trusted approval-token setup and approved-user
   recovery paths. Do not assume a dashboard toggle or database RLS provides
   this control; validate the supported mechanism with the provider.
4. If no such control exists, review an onboarding redesign that withholds
   password-update-capable Auth identities or sessions until approval, including
   email verification, OAuth, recovery, and existing-account migration. The
   current application checks or changes to its UI alone cannot close this gap.

Migrations `017_approval_notification_outbox.sql` and
`018_approval_setup_redemption_recovery.sql` are forward-only and require
DBA review of the target `app_user`/
`role` schema, RLS/function grants, and the existing password setup reservation
RPCs. Supabase Auth password updates occur outside the PostgreSQL transaction.
Redemption first claims the token and reserves account eligibility; it does not
mark the token used before calling Auth. Confirmed Auth success atomically
marks the token used and releases the reservation. If Auth succeeds but its
response is lost, or the database cannot confirm completion, the claim and
reservation remain and the link cannot be reused until outcome recovery.

Do not retry the password update or clear the reservation based on a timeout.
An Auth operator must verify whether the update succeeded and that no request
is still in flight. A database owner can then use the owner-only
`recover_approval_setup_redemption` RPC: report success to finalize consumption,
or confirmed failure to release the reservation while preserving an unexpired
link. An expired link can be replaced through the authorized Superadmin
notification retry. Validate migration and concurrent redemption behavior only
in a disposable DEV database.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
