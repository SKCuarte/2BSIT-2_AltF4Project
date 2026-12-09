# Hope, Inc. ERP — Sprint 1

Welcome to the **Hope, Inc. ERP** project repository! This repository houses the codebase, database scripts, governance documentation, and project tracking for Sprint 1.

---

## 🚀 Repository Setup & Quick Start

### Prerequisites
- **Git** (latest release)
- **Node.js** (v18 or higher recommended)
- **Supabase** (PostgreSQL cloud database platform, configured in `.env`)

### Local Installation
1. **Clone the repository:**
   ```bash
   git clone https://github.com/SKCuarte/2BSIT-2_AltF4Project.git
   cd 2BSIT-2_AltF4Project
   ```
   
---

## Web Registration Setup

The registration API stores account profiles in Supabase's `public.app_user` table. Use the database team's current migrations for the project schema; do not apply ad-hoc schema changes from this application repository. Configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and the server-only `SUPABASE_SERVICE_ROLE_KEY` in `web/.env.local`. Never use the service-role key in client-side code or expose it through a `NEXT_PUBLIC_` variable.

For Google registration, enable the Google provider in Supabase Authentication settings and configure its OAuth credentials. Add the app callback URL (for example, `http://localhost:3000/auth/callback?intent=register`) to Supabase's allowed redirect URLs. In Google Cloud, set the Supabase OAuth callback (`https://<project-ref>.supabase.co/auth/v1/callback`) as an authorized redirect URI.

Manual registration collects first name, last name, and Gmail, sends a Supabase Auth invitation, and creates a Pending `app_user` profile. New and existing emails receive the same neutral response; an existing account does not receive a new invitation through this form. The applicant must verify the invitation email before the registration appears in the Superadmin approval queue. After approval, an approval notification provides a one-time password setup link; successful setup redirects the user to Login. The app accepts either the existing invitation access-token fragment or the documented `token_hash` fragment and validates it through Supabase Auth. Configure CAPTCHA/rate limits before exposing public registration.

The registration page also supports Google OAuth as an optional verified alternative. Add `http://localhost:3000/auth/callback?intent=register` (and the deployed callback URL) to Supabase Authentication's allowed redirect URLs. In Google Cloud, set the Supabase OAuth callback (`https://<project-ref>.supabase.co/auth/v1/callback`) as an authorized redirect URI. The Google provider must be enabled in Supabase and configured with its OAuth credentials. New Google profiles remain `Pending`; after approval, they may continue signing in with Google without setting an application password. The approval setup link can optionally add an application-password sign-in method. The dashboard remains inaccessible until approval and all other account eligibility checks pass. Manual registration invitations are sent through Supabase Auth's configured email delivery; approval notifications use a separate application SMTP transport. Configure and test these email systems independently; neither guarantees unlimited delivery.

## Login and session setup

The login flow uses Supabase Auth and cookie-backed `@supabase/ssr` sessions. Blocked, pending, rejected, or unlinked accounts are denied. Accounts marked for first-time setup must use their approval email link before signing in; a registration claim or ordinary session cannot authorize setup. A successful setup clears the first-login marker and directs the user to `/login`. Supabase Auth handles password hashing and its configured failed-attempt rate limits.

For S1-DEV-03, the authentication routes use the schema from `db/migrations/003_user_management.sql` and `004_supabase_auth_profiles.sql`: `app_user` has a BIGINT `id`, a UUID `auth_user_id`, and a BIGINT `role_id` foreign key to `public.role(id)`, alongside `status`, `is_blocked`, and `approval_status`. Resolve role names through the `public.role` table; `app_user` does not have a text `role` column. Do not apply alternate schemas or migrations without an approved reconciliation and backfill plan.

The active database migrations remove `must_set_password` from `public.app_user`; they do not define `profiles.must_change_password`. User Management lets approved, active Admins and Superadmins create regular Users with `approval_status = 'Pending'` and `app_metadata.must_change_password: true` using the server-side Supabase Auth Admin API. Manual public registration creates a Pending Auth user and sends a Supabase Auth invitation for email verification. The server issues a signed HTTP-only registration claim only after the invitation is verified and the matching Pending profile is updated. Only verified Pending registrations can be approved; after approval, the approval notification provides a one-time password setup link. Never set the first-login flag from browser code or expose the service-role key.

## Password recovery setup (S1-DEV-04)

The Forgot Password page requests a Supabase Auth recovery email. Supabase Auth owns the expiring recovery link and password update; no password or reset token is stored in the application database. The callback verifies the recovery link, then the reset form requires that recovery session, an 8–128 character password, and a matching confirmation. The proxy continues to enforce account approval and blocked-user restrictions.

Recovery uses the PKCE confirmation link, opened in the same browser and origin
that requested it. The reset endpoint verifies Supabase-signed recovery claims;
implicit-token and token-hash callback links are not accepted. The application
attempts to revoke the recovery session after a successful update. If revocation
fails, the user must sign out; an issued access token may remain valid until it
expires. This check protects the application's reset endpoint, not direct calls
to Supabase Auth, which permits authenticated users to update their passwords.

In Supabase Dashboard, set the **Site URL** to the deployed app origin and add the recovery callback to **Authentication → URL Configuration → Redirect URLs**:

- Local: `http://localhost:3000/auth/recovery-callback`
- Preview: `https://<exact-preview-host>/auth/recovery-callback`
- Deployed: `https://<your-app-domain>/auth/recovery-callback`

Replace `<exact-preview-host>` with the hostname of the Preview site, then add the full callback URL under **Authentication → URL Configuration → Redirect URLs**. The app builds the callback from the current site origin, so local and Preview requests return to the same environment that requested the email.

Keep the Supabase Auth email provider enabled. The password recovery email template must retain Supabase's confirmation link (the default `{{ .ConfirmationURL }}` works); Supabase sends the link to the callback above. Ensure recovery links have an expiration configured. Supabase's built-in SMTP is restricted to pre-authorized project-team email addresses and is limited to 2 emails per hour. Use a custom SMTP provider in **Authentication → SMTP Settings** for other recipients or regular testing/production delivery. This Supabase Auth SMTP setting does not configure application approval emails; configure the application's `SMTP_*` settings separately. Both providers enforce their own sending limits and cooldowns. Email branding and a shorter expiry are optional recommendations.

## User Management (S1-DEV-05)

Approved, active Admins and Superadmins can open **User Management**; regular Users cannot. Superadmins can view all roles and Pending users, edit account names, block or unblock Users, promote or demote eligible User and Admin accounts, and manage rights for eligible Users and Admins. Admins can view non-Pending Admin and User accounts but manage only Users; Admin rows have no actions. Only Superadmins have implicit module rights; Admins and Users need explicit grants.

The page and each API operation verify the signed-in administrator and target role on the server. Admin listings exclude Superadmin and Pending accounts before counting or pagination. Rights writes and role changes require migrations 019 and 020; without 020, they fail closed. Role changes revoke active grants transactionally while retaining inactive history. Both migrations require database review and authorization before deployment.

## Superadmin approvals and role management (S1-DEV-06)

Only an approved, active Superadmin can review pending User registrations, approve or reject them, and promote or demote approved, active, unblocked accounts between User and Admin. Approval sets `approval_status` to `Approved` and account `status` to `Active`; rejection sets `approval_status` to `Rejected`. Server routes re-verify the caller's role for every operation. Superadmin names can be edited, but Superadmins cannot be blocked or demoted through User Management.

Migration `008_protect_last_superadmin.sql` adds database triggers that prevent deleting, truncating, or making the last active, unblocked, approved Superadmin ineligible by changing its role, `status`, `is_blocked`, or `approval_status` (or by deactivating/renaming the Superadmin role). Checks are serialized with an advisory transaction lock and also apply to `service_role`, which bypasses RLS. The guard only reads `role_id`; a legacy text `role` column, if present in a database, must be kept in sync separately. Superusers can still bypass triggers with `session_replication_role`.

---

## 👥 Team Roles & Responsibilities

| Role | Lead / Assignees | Key Scope |
| :--- | :--- | :--- |
| **Scrum Master** | Shanelle Kyan Cuarte (`SKCuarte`) | Governance, Branch Protection, Issue Templates, Board Management |
| **DB Admin** | John Elijah Pangilinan (`elijahpangilinan200...`) | Schema Migrations, Base Tables, Seed Data (`audit_log`, `app_user`) |
| **Developer** | Shan Michael De Leon (`shandeleon09-dot`) | App Scaffolding, User Reg/Auth API, Session & Rights Dialog Screens |
| **Tester** | Joshua Morning Lazaro (`morninglazaro644-art`) | Test Plans, Permission Matrix Tests, User Mgmt Test Cases |
| **UI/UX Designer** | Marl Gem Barozo (`usr-Chr0nos`) | Module Layouts, Main Page Sidebar, User Interface Mocks |

---

## 📋 Git & Workflow Guidelines

### 1. Branch Naming Convention
All feature branches must strictly follow this naming format:
`feature/<TASK_ID>-<short_description>`
> *Example:* `feature/S1-SM-01-repo_setup` or `feature/S1-DBA-01-db_setup`

### 2. Pull Request Rules
- All PRs must link their primary issue using `Closes #<issue_number>` in the description.
- PR titles must include the issue's task ID, and each PR must stay focused on one issue or independently reviewable responsibility; split unrelated changes.
- Minimum **1 peer review approval** is required before merging into `main`.
- Must pass Definition of Done (DoD) checks.

### 3. Commit Message Format
Use standard conventional commits:
- `docs(SM): ...`
- `feat(DEV): ...`
- `fix(DBA): ...`
- `test(TST): ...`

---

## 📚 Documentation Links

- [Project Board Documentation](.github/docs/BOARD_SETUP.md)
- [Issue & PR Templates](.github/ISSUE_TEMPLATE/)