This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Dashboard authorization

The dashboard reads the active role and rights from the database on the server.
Eligible Admins and Superadmins receive active catalogue rights implicitly;
Users require active explicit grants. The landing page contains a welcome
message and navigation-only Quick Actions for modules the user can access.
Admins and Superadmins also receive a User Management shortcut; the management
interface and Pending Approvals remain on `/dashboard/users`.
System Settings remains restricted to Superadmins.

The Customers, Products, Human Resources, Sales, and Reports pages are protected
placeholders. They display the module description and permission labels from
the active rights catalogue, filtered to the current user's effective rights.
Users see only their active assignments; Admin and Superadmin permissions
follow their existing implicit catalogue grants. Accounts without effective
rights for a module are redirected to `/no-access`. These pages do not perform
CRUD, sales, reporting, or other business operations. User Management remains
the only functional business module in this sprint.

Next.js Proxy checks registered dashboard and API module paths, redirecting
denied page requests to `/no-access` and returning HTTP 403 for denied API
requests. It fails closed for unmapped nested routes and mutations. Before
adding business data access, apply database migration
`009_protect_dashboard_module_data.sql` to prevent bypassing server checks
through Supabase's direct API. When adding an operation, explicitly map its
route and action in `routeRequirement` and call `requireRight(module, action)`
in the server page, route handler, or server action before reading or changing
data. Actions are the exact active `rights.action` values; omitting the action
checks module access only. Handle unavailable and unauthenticated results
separately from forbidden results. Existing administrator APIs retain their own
stricter authorization checks.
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

### Registration and decision notifications

Manual email registration creates an unconfirmed Supabase Auth identity and a
Pending `app_user` profile without sending an email. The applicant sees
"Waiting for approval..." on screen. Admins and Superadmins can decide any
Pending User registration, including an unverified address. An approval stores
an outbox event and one-time setup-token digest atomically with the Approved
transition. A rejection stores its own event atomically with the Rejected
transition. Both events snapshot the email address from the registered profile;
the browser cannot choose a recipient.

The approval email contains the secure password-setup link. Redeeming that link
confirms the Auth email and sets the first password; only then is
`app_user.email_verified_at` recorded and the token consumed. Rejection mail
uses a neutral message without an administrative reason. Google OAuth
registrations continue to use Google's already-confirmed email. The existing
`/auth/verify-email` callback remains for legacy invitation links; it is not
part of new manual registration.

Google sign-in and registration require the Google provider to be enabled in
the target Supabase DEV project's Auth provider settings. Register the
Supabase-provided OAuth callback URI with the Google OAuth client and allowlist
`<APP_BASE_URL>/auth/callback` in Supabase Auth URL Configuration. Keep the
Google client credentials in Supabase DEV settings, not in the repository.

### Automatic notification delivery

The approval and rejection outbox shares the existing
`approval_notification_outbox` table. The decision RPC creates one unique
event per account and decision in the same transaction. The web request makes
an immediate delivery attempt, while the scheduled GitHub Actions workflow
`registration-notification-outbox.yml` independently processes up to 20 due
events every five minutes. It calls the service-role-only claim RPC, which
leases each event so concurrent workers and Superadmin retries cannot claim it
at the same time. Each event is handled independently; one failure does not
stop the batch.

Failed deliveries remain in the outbox with sanitized error codes and
exponential cooldowns from two minutes to six hours. The scheduled worker
retries due events automatically; stale leases become claimable again after
five minutes. Superadmin-only monitoring and manual retry remain available in
User Management. A message is marked sent only after Nodemailer reports the
registered recipient as accepted by the SMTP relay. Relay acceptance is not
proof that the message reached an inbox.

For automatic processing, configure these repository Actions secrets:
`NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_BASE_URL`,
`APPROVAL_SETUP_TOKEN_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
`SMTP_PASSWORD`, and `SMTP_FROM`. The worker runs from the default branch;
enable GitHub Actions and verify scheduled workflow runs after deployment.
The application SMTP provider, sender authorization, quotas, recipient policy,
and bounce handling must also be configured and tested in DEV. Supabase Auth
SMTP settings are separate and do not deliver approval/rejection messages.

SMTP cannot provide exactly-once delivery across a provider-acceptance and
database-acknowledgment failure. The outbox guarantees one event and safe
concurrent claims; retries reuse the same event ID and deterministic Message-ID,
but a relay that accepted a message before its response was lost may receive a
retry. Configure a provider with idempotent send semantics if strict
duplicate-free delivery is required. Do not promise unlimited email delivery.

Do not copy tokens, service-role keys, or SMTP credentials into logs,
screenshots, templates, or client configuration. An uncertain Auth password
update retains its setup reservation without expiry until an Auth operator
confirms the outcome and a privileged DB operator performs reviewed recovery.
Never clear a reservation merely because of its age or a request timeout.

### Approval email and first-time password setup

Only a successful Pending-to-Approved database transition creates an
approval notification event. The same transaction stores one SHA-256 token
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
handling in DEV before enabling notifications. Delivery means the relay
accepted the message, not that it reached the inbox.

Delivery attempts use exponential cooldowns, starting at two minutes and
capped at six hours. The scheduled worker retries due notifications; a
Superadmin can also retry a due event in User Management. If SMTP delivery is
unavailable, the decision remains committed and its event stays retryable.
Approval retries reuse the same single-use token unless it is expired or near
expiry, when the token is rotated before sending.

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

### Password recovery email

Forgot Password continues to call Supabase Auth
`resetPasswordForEmail` with `/auth/recovery-callback` as the redirect. In the
Supabase Dashboard, allowlist
`<APP_BASE_URL>/auth/recovery-callback` under Auth URL Configuration and review
the Auth recovery email template so recipients receive a clear Reset password
message and a working reset link. Test the complete email-to-callback flow
with a disposable account in DEV, including link expiry and single use. The
application confirmation message is deliberately neutral ("If an account
exists...") and does not prove that Supabase sent or delivered an email.
Supabase's configured SMTP provider and its quotas/cooldowns govern delivery;
do not promise unlimited sends. Application-level abuse protection must remain
enabled.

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

`npm run dev` starts the development-only HTTP entry point. Each start generates
one identifier, passed to Proxy in an internally replaced request header. The
first root visit per browser cookie jar shows the landing page and sets a
separate HttpOnly navigation marker; later visits use the existing authentication
and account checks. The first visit does not refresh or otherwise modify the
Supabase session; later checks may refresh it normally. The marker is not an
authentication credential. Use `PORT` or `npm run dev -- --port 3001` to choose
a different port; `--hostname` controls the listening interface. Start with
this script, not `next dev` directly. Other `next dev` CLI flags are not
supported.

Speculative prefetches and HEAD requests do not set the marker. Concurrent first
visits can both show the landing page before either response sets the shared
browser cookie; blocked cookies, failed responses, cached navigation, and
external prefetches can also prevent an exact once-only visit. A fresh document
navigation avoids using an already cached client-side route. Cookies are shared
by hostname rather than port, so simultaneous development servers on different
ports of the same host can replace each other's markers.

The development entry point must not be used in production. Production currently
retains the existing root redirect policy and has no startup-marker behavior.
Before enabling that behavior in production, implement and configure a shared,
deployment-wide epoch whose lifecycle is coordinated across all instances; do
not generate separate epochs in serverless cold starts or individual replicas.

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
