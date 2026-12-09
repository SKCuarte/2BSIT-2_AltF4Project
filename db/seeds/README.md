# Seeds

Add repeatable PostgreSQL seed scripts here as `NNN_description.sql`. The seed runner executes every file in lexical order in its own transaction on every run. Make each seed idempotent with stable keys and `INSERT ... ON CONFLICT ...` handling. Do not put credentials, plaintext passwords, or real personal data here.

## Task 5 seeds

`010_default_roles.sql`, `020_system_modules.sql`, and `030_rights_catalogue.sql` seed the 3 roles, 7 modules, and 37 rights, including the Audit Log module and its view right; the last file fails if any count is wrong. They use `ON CONFLICT DO NOTHING`, so `npm run db:seed` is safe to repeat. They target the migration-chain schema (migrations 001-007).

`040_demo_customer_product_price_history.sql` adds five fictional Customers with varied payment terms, five Products with varied units, and three effective-date prices for each demo Product. Stable IDs and `ON CONFLICT DO NOTHING` keep it repeatable and leave the existing Sprint 1 superadmin seeds unchanged. `db/verification/demo_customer_product_price_history_verification.sql` checks the fixture values and expected row counts after repeated seeding.

`050_demo_hr_data.sql` adds fictional departments, jobs, three employees, and six effective-dated job-history rows. Employee E-005 has active assignments showing a job/department change, and E-007 includes an inactive history row to demonstrate soft-deleted history. The seed uses stable IDs and `ON CONFLICT DO NOTHING`, so it does not overwrite existing sample rows. Run `npm run db:seed` twice, then `psql -v ON_ERROR_STOP=1 -f db/verification/hr_demo_data_verification.sql` to verify the fixtures, distinct per-employee effective dates, and absence of orphaned HR references.

### Team Superadmins

1. Copy `team.example.csv` to `team.csv` (gitignored) and enter the real names and emails. The header must be exactly `first_name,last_name,email`; commas inside fields are not supported.
2. Set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in root `.env`, then run `npm run db:seed:team`. Each member gets a confirmed Supabase Auth identity with **no password** and an approved `Superadmin` `app_user` row. Migration 004 moved credentials to Supabase Auth, so `password_hash` and `must_set_password` no longer exist; "no password" means an Auth user whose password is empty. An existing account with another role is reported, never promoted.
	For an app configuration stored in `web/.env.local`, use `npm run db:seed:team:web`; it maps `NEXT_PUBLIC_SUPABASE_URL` and the server-only `SUPABASE_SERVICE_ROLE_KEY` and uses the Supabase HTTPS Auth and Data APIs, so it does not need `DATABASE_URL`. It supports the main project's UUID `app_user.id` and text `role` schema. Existing accounts with another role are never promoted.
3. Set `APP_BASE_URL` (the deployed app origin) and run `npm run db:setup-links:web` (or `npm run db:setup-links` for root `.env`) in a terminal. For each `team.csv` member that exists, is unblocked, and has never signed in, it asks Supabase Auth for a recovery link and prints `APP_BASE_URL/auth/recovery-callback#token_hash=...&type=recovery` once. Output to a pipe or file is refused, and nothing is stored by the script. Re-running prints a new link; Supabase controls link expiry (Authentication settings). Use `--email` to target one member.

### How the link is consumed

The link is consumed by pages already on `main` (S1-DEV-04, PR #76), so this task adds no new web code: `/auth/recovery-callback` reads `token_hash` from the URL fragment (kept out of server logs) and calls `supabase.auth.verifyOtp({ token_hash, type: 'recovery' })`; `/reset-password` then requires that recovery session and calls `supabase.auth.updateUser({ password })`; the app proxy still denies blocked and unapproved accounts. The `password_reset_token` table from Task 4 is not used by this flow; it stays available for a future custom token flow.

### Dev-only users

`npm run db:seed:dev` creates Admin Lisa Park and User Alex Rivera (`example.invalid` emails, a few rights each, granted by the first Superadmin) with no passwords. It refuses unless `DB_ENV=development` and the actual connection host is localhost or listed in `DB_ALLOWED_DEV_HOSTS`. Remote connections also require `DB_CONFIRM_DEV_PROJECT=<lowercase host>/<database>/<user>` for the exact DEV target and certificate-verified TLS; connection options that disable verification are rejected. When `DATABASE_URL` is set, its effective host, database, and user take precedence over separate `DB_*` values, including connection-string query overrides. A shared Supabase pooler user must include the DEV project reference. These settings cannot prove the target is non-production; independently verify the DEV project before running it. The command lives outside the lexical seed runner so `db:seed` never runs it. Run `npm run db:setup-links -- --email <address>` afterwards for a dev user; add the address to `team.csv` first.

Account-seeding and setup-link scripts require HTTPS and certificate verification for remote Supabase APIs. When an Auth API is configured, database-backed account seeds also require its URL and the effective database connection to identify the same project. Hosted connections use the standard project URL with either its direct database hostname or a shared pooler and project-qualified user; local API URLs require a local database. Custom domains are not accepted by this project-matching safeguard.

### Secret protection

`.gitignore` contains `.env`, `.env.*` (except `.env.example`), and `db/seeds/team.csv`. Enable the hook once per clone with `git config core.hooksPath .githooks`; it runs `npm run check:secrets`, which fails if a staged `.sql` file has a bcrypt or Argon2 hash or `password =`, or if `team.csv` or a real `.env` is staged. CI runs the same check on every tracked file.

### Verification checklist

- [ ] `npm run db:seed` twice in a row succeeds with no errors and no extra rows.
- [ ] `psql -f db/verification/demo_customer_product_price_history_verification.sql` passes after the repeat seed run.
- [ ] `psql -f db/verification/seed_verification.sql` shows every row `passed = t`: roles 3, modules 7, rights 37, Customer 3, Product 6, Human Resources 10, Departments 3, Sales 7, Reports 7, Audit Log 1.
- [ ] `SELECT COUNT(*)` of Superadmin rows equals the number of rows in `team.csv`, all `Approved` and unblocked.
- [ ] `npm run db:setup-links:web` prints one link per team member who has not signed in; running it again prints a different link.
- [ ] Opening the link lands on `/reset-password`; setting a password succeeds, the member can sign in, and reopening the same link fails.
- [ ] `git status` does not list `db/seeds/team.csv`, and `npm run check:secrets -- --all` passes.