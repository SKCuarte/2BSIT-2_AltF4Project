# Hope, Inc. ERP Database Setup

This guide targets PostgreSQL 15+ and works on Windows, macOS, and Linux. It uses a local PostgreSQL installation for daily work and recommends one shared hosted development database only for integration. The committed migration files are the schema source of truth, so both environments must run the same migrations; do not make manual schema changes that are not captured in a new migration.

## Repository Layout

```text
.env.example
.gitignore
package.json
package-lock.json       # created by npm install; commit it for repeatable installs
db/
   README.md
   migrations/           # numbered forward-only SQL; HOPE base structure migration
   seeds/                # numbered idempotent SQL seed files
   backups/              # local ignored PostgreSQL custom-format backups
   scripts/
      db.js               # migrate, status, and guarded dev reset
      seed.js             # repeatable seed runner
      backup-restore.js   # local-only database backup and restore
```

## Team Database Choice

| Approach | Advantages | Trade-offs |
| --- | --- | --- |
| Each student installs PostgreSQL locally | Private, works offline, no shared credentials | Each person maintains a local service and data |
| One shared hosted free-tier database | One integration target, no local server setup | Internet required; free-tier limits, shared data, and careful credential handling |
| Local daily work plus shared integration | Fast isolated work and a common integration check | Requires keeping local and shared environments aligned |

**Recommendation: local PostgreSQL for daily development, plus one hosted dev database for integration.** Keep both at PostgreSQL 15+ and apply the same numbered migrations. Use separate credentials per environment; never put hosted credentials in the repository or share them in chat. Do not point `db:reset` at the hosted database.

Before applying the baseline migrations to an existing Supabase project, compare its public schema with the migration files. PostgreSQL treats quoted uppercase names such as `"CUSTOMER"` as different from lowercase `customer`; applying the baseline to a project with lowercase legacy tables can create a second set of tables. Migration 004 also refuses populated `app_user` or legacy `profiles` tables. Use a fresh development project or a separately reviewed forward-only reconciliation plan; do not apply the baseline to Production.

## Install PostgreSQL

1. Install PostgreSQL 15 or newer using the official installer for your operating system: [postgresql.org/download](https://www.postgresql.org/download/). Keep the default port `5432` unless it is already in use. On Windows, the installer can also install pgAdmin; on macOS and Linux, follow the package instructions for your distribution.
   Expected: the PostgreSQL server is running and `psql`, `pg_dump`, and `pg_restore` are available in a new terminal.
2. Verify the client version:
   ```text
   psql --version
   pg_dump --version
   pg_restore --version
   ```
   Expected: each PostgreSQL client tool reports version 15 or newer. Add PostgreSQL's `bin` directory to `PATH` if the commands are not found.
3. Install Node.js 18 or newer from [nodejs.org](https://nodejs.org/) if it is not already installed. This repository's database commands use npm, which is included with Node.js.
   Expected: `node --version` reports `v18` or newer and `npm --version` prints a version.

## Create a Development Database

Use the PostgreSQL administrator account only for initial setup and the optional local reset command. Create a separate `hope_app` login for the runner. Connect from a terminal:

```text
psql -U postgres -d postgres
```

At the `postgres=#` prompt, create the role and database, then set the role password through psql's hidden prompt:

```sql
CREATE ROLE hope_app LOGIN;
\password hope_app
CREATE DATABASE hope_dev;
GRANT CONNECT, TEMPORARY ON DATABASE hope_dev TO hope_app;
\connect hope_dev
GRANT USAGE, CREATE ON SCHEMA public TO hope_app;
\quit
```

Expected: psql reports `CREATE ROLE`, `CREATE DATABASE`, and `GRANT`; `\password` asks for a password twice without displaying it. Store that password only in your local `.env`. The app role can connect and create project objects in this one database, but cannot create or manage other databases. If your local administrator is not named `postgres`, use that login for the connection and the reset settings below.

## Clone and Configure

1. Clone the team repository and enter its folder:
   ```text
   git clone https://github.com/SKCuarte/2BSIT-2_AltF4Project.git
   cd 2BSIT-2_AltF4Project
   ```
   Expected: the project files, including `package.json` and `db/`, are present.
2. Copy `.env.example` to `.env`. This Node command works the same in PowerShell, Command Prompt, macOS, and Linux:
   ```text
   node -e "require('node:fs').copyFileSync('.env.example', '.env')"
   ```
   Expected: a local `.env` file is created. It is ignored by Git.
3. Edit `.env` with your own local database password. Keep `DB_ENV=development`, `DB_HOST=localhost`, `DB_NAME=hope_dev`, `DB_USER=hope_app`, and `DB_SSL=false`. For local reset only, set `DB_ADMIN_USER` and `DB_ADMIN_PASSWORD` to a local PostgreSQL administrator. Leave `DB_ALLOWED_DEV_HOSTS` empty for local work.
   Expected: `.env` contains local settings and no committed or shared credentials.

## Install and Run

1. Install the project dependencies:
   ```text
   npm install
   ```
   Expected: npm completes successfully and creates `node_modules/` and `package-lock.json`. Commit `package-lock.json` when it is first generated so teammates install the same dependency tree.
2. Check schema status:
   ```text
   npm run db:status
   ```
   Expected on a fresh database before migration: every migration file in this checkout is `PENDING`.
3. Apply migrations:
   ```text
   npm run db:migrate
   ```
   Before connecting, this requires `DB_ENV=development` and an explicit
   `DB_NAME`. Local database names must end in `_dev` or `_development`.
   Remote database names must have that suffix, except that recognized Supabase
   direct and shared pooler hosts can use `postgres`. Remote migrations require
   the exact `DB_HOST` in `DB_ALLOWED_DEV_HOSTS`, `DB_SSL=true`, and
   `DB_CONFIRM_DEV_PROJECT=<lowercase DB_HOST>/<DB_NAME>/<DB_USER>`. Use the
   actual database user, including its project reference for a shared Supabase
   pooler, so the confirmation identifies the intended connection. Use a
   direct connection or session-mode pooler; transaction pooling cannot preserve
   the session advisory lock. The standard Supabase transaction-pooler port
   `6543` is rejected. Set these values only in the ignored local `.env`; do not
   include a password or connection string in the confirmation. A shared pooler
   host can serve both DEV and production, so its allowlisting alone does not
   distinguish projects. These settings are safeguards, not proof that a target
   is non-production; verify the DEV project independently before running the
   command. `db:reset` has different guards.
   Expected: every migration file in this checkout is reported as applied and recorded in `public.schema_migrations`, in filename order.
4. Confirm migration status:
   ```text
   npm run db:status
   ```
   Expected: every migration file in this checkout is `APPLIED`, including `031_active_customer_product_views.sql`, `032_active_view_role_permissions.sql`, `035_employee_current_job_as_of.sql`, `036_independent_module_access.sql`, `037_department_crud_rpc.sql`, and `038_jobhistory_active_effective_date.sql`.
5. Run repeatable seed scripts:
   ```text
   npm run db:seed
   npm run db:seed
   ```
   Expected: each seed file runs successfully in lexical order on both executions. The seed scripts use stable keys and conflict-safe inserts so rerunning them does not create duplicates or overwrite existing sample data.
6. Verify the fictional HR demo data:
   ```text
   psql -v ON_ERROR_STOP=1 -f db/verification/hr_demo_data_verification.sql
   ```
   Expected: all three demo employees have active history, the effective dates are distinct per employee, the inactive history fixture is present, and no HR relationship is orphaned.

All runner commands are npm scripts and use the same syntax on Windows, macOS, and Linux. Migration files are ordered lexically, SHA-256 checked against the exact applied file, and run in individual transactions. The seed runner replays every ordered SQL seed in its own transaction, so each seed must use stable keys and idempotent inserts such as `ON CONFLICT DO NOTHING` or a deliberate upsert.

## Local Backups and Restore

The `db:backup` and `db:restore` commands require PostgreSQL's `pg_dump` and `pg_restore` client tools on `PATH`. They use the `DB_HOST`, `DB_PORT`, `DB_USER`, and `DB_PASSWORD` values from the ignored `.env`; credentials are passed to PostgreSQL through the child process environment, not command-line arguments. Both commands require `DB_ENV=development`, a database name ending in `_dev` or `_development`, and a loopback host (`localhost`, `127.0.0.1`, or `::1`). They refuse hosted, shared-pooler, and Production targets, even if a remote host is allowlisted for other development commands.

Create a timestamped custom-format archive containing the database schema and data:

```text
npm run db:backup
```

The output is written under `db/backups/`, which is gitignored. The archive omits role ownership and ACL metadata so it can be restored using the configured development user; it does not contain cluster-wide roles or other databases.

Restore requires an existing local development target, an explicit backup path, and the exact destructive confirmation `RESTORE <target-database>`:

```text
npm run db:restore -- --file "db/backups/hope_dev-2026-12-08T01-02-03-004Z.dump" --target hope_restore_dev --confirm "RESTORE hope_restore_dev"
```

The restore uses `pg_restore --clean` in a single transaction, replacing objects from the archive in the selected database. It does not create or drop the database; create a disposable empty target first when you need an exact copy, or restore over a development database only after confirming the target and retaining any backup you need. Never restore into hosted/shared or Production databases.

## Index Review

The applied migrations were reviewed for primary/unique indexes, foreign-key lookup indexes, status filters, and the repository's listing/search/as-of query patterns. No additional index was justified, so this task adds no index migration.

- Migration `001` supplies primary-key indexes; status indexes `idx_employee_status`, `idx_department_status`, `idx_job_status`, `idx_jobhistory_status`, `idx_customer_status`, `idx_product_status`, `idx_pricehist_status`, `idx_sales_status`, `idx_salesdetail_status`, and `idx_payment_status`; HR foreign-key lookups `idx_jobhistory_employee`, `idx_jobhistory_job`, and `idx_jobhistory_department`; and transaction lookups `idx_pricehist_product`, `idx_sales_customer`, `idx_sales_employee`, `idx_salesdetail_sale`, `idx_salesdetail_product`, and `idx_payment_sale`.
- Migration `003` indexes application-user role/employee lookups, rights-by-module sorting, and active permission grants and grantors.
- Migrations `007` and `017` index password-token expiry/open-token lookups and approval-notification retry scheduling.
- Migration `026` indexes product/effective-date price history for as-of lookup.
- Migrations `027` and `028` provide Customer/Product filter, ordering, and trigram search indexes for their respective uppercase HOPE and lowercase live schemas; migration `031` adds active-view name lookup indexes.

The separate active employee/effective-date index work is tracked under #135 and is not duplicated here. Reassess coverage with actual query plans and workload statistics when new filters or orderings are introduced; do not add another index solely because a column is frequently mentioned.

## Local Supabase Auth Stub

Use this only with a disposable local `hope_dev` database when reproducing migrations and verification. It creates a minimal `auth.users` reference table and API-role stand-ins; it is not a Supabase Auth service. Never create these mock identities in a hosted or Production Supabase project.

Connect as the local PostgreSQL administrator:

```text
psql -h localhost -U postgres -d hope_dev
```

Run the following once in that disposable database before `npm run db:migrate`:

```sql
DO $$
BEGIN
   IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
      EXECUTE 'CREATE ROLE anon NOLOGIN';
   END IF;
   IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE 'CREATE ROLE authenticated NOLOGIN';
   END IF;
   IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
      EXECUTE 'CREATE ROLE service_role NOLOGIN BYPASSRLS';
   END IF;
END;
$$;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE TABLE IF NOT EXISTS auth.users (
   id UUID PRIMARY KEY, email TEXT, email_confirmed_at TIMESTAMPTZ
);
INSERT INTO auth.users (id, email, email_confirmed_at) VALUES
   ('00000000-0000-4000-8000-000000000001', 'verify.user@example.invalid', CURRENT_TIMESTAMP),
   ('00000000-0000-4000-8000-000000000002', 'verify.admin@example.invalid', CURRENT_TIMESTAMP),
   ('00000000-0000-4000-8000-000000000003', 'verify.superadmin@example.invalid', CURRENT_TIMESTAMP),
   ('00000000-0000-4000-8000-000000000004', 'verify.grantor@example.invalid', CURRENT_TIMESTAMP)
ON CONFLICT (id) DO NOTHING;
GRANT USAGE ON SCHEMA auth TO hope_app;
GRANT REFERENCES ON TABLE auth.users TO hope_app;
GRANT SELECT ON TABLE auth.users TO hope_app;
\quit
```

Migration 004 requires both `app_user` and any existing `profiles` table to be empty.
After migration 011, `db/verification/user_management_verification.sql` requires
the matching verified-email fixtures above. `ON CONFLICT DO NOTHING` will not
repair existing fixture rows; use a clean disposable database. The separate
`db/verification/registration_email_verification.sql` is prepared for the
disposable stub and must be run as a local database administrator. Neither
script has been verified against a database for this change.

Migration 024 supersedes the verified-email-before-approval rule for new manual
registrations: registration sends no Auth invitation, and the approval setup
link confirms the Auth email when the first password is set. Run
`db/verification/registration_notification_outbox_verification.sql` and
`node db/verification/registration_notification_concurrency.js` only against
the disposable local database after applying all migrations. The latter is
guarded to localhost development databases.

Task 3 migration 006 enables RLS and revokes direct privileges on `app_user` and `user_permission` from `PUBLIC`, `anon`, and `authenticated`. Only the server-side `service_role` keeps direct table/identity-sequence access; never expose its secret key to browser code.

Task 4 migration 007 adds the protected `password_reset_token` table for password setup and reset. Token expiry values belong in application configuration: 24 hours for `set_password` and 30 minutes for `reset_password`. See `db/migrations/README.md` for the issuance transaction, validation query, cleanup statement, and raw-token handling requirements. Run `db/verification/password_reset_token_verification.sql` only against the disposable local/test database; it rolls its fixtures back and must not run against hosted Auth or Production.

## Disposable Runner Smoke Test

This test uses a separate database and an empty migration; do not use a database containing project data. First create the disposable database as a PostgreSQL administrator, then grant the app role access:

```sql
CREATE DATABASE hope_smoke_dev;
GRANT CONNECT, TEMPORARY ON DATABASE hope_smoke_dev TO hope_app;
\connect hope_smoke_dev
GRANT USAGE, CREATE ON SCHEMA public TO hope_app;
```

Temporarily set `DB_NAME=hope_smoke_dev` in `.env`, then run these same commands on all operating systems:

```text
node -e "require('node:fs').writeFileSync('db/migrations/999_smoke_test.sql', '')"
npm run db:migrate
npm run db:status
```

Expected output for the migrate and status commands:

```text
Applied 999_smoke_test.sql (sha256 e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855)
APPLIED 999_smoke_test.sql
```

After the test, run `npm run db:reset`, type `RESET hope_smoke_dev`, restore `DB_NAME=hope_dev`, and remove the temporary file with:

```text
node -e "require('node:fs').unlinkSync('db/migrations/999_smoke_test.sql')"
```

The output above is the expected result; it must not be presented as an executed test unless the commands were run against PostgreSQL.

## Verify

Connect using the app role:

```text
psql -h localhost -p 5432 -U hope_app -d hope_dev
```

At the psql prompt, first check the PostgreSQL version and whether the migration table exists:

```sql
SELECT current_setting('server_version') AS server_version;
SELECT to_regclass('public.schema_migrations') AS migration_table;
```

PostgreSQL should be version 15 or newer. On a fresh database before the runner creates the tracking table, `migration_table` is null; skip the next query and exit with `\quit`. If the table exists, `migration_table` is `schema_migrations`; then run:

```sql
SELECT filename, checksum, applied_at FROM public.schema_migrations ORDER BY filename;
\quit
```

After all twenty-seven migrations are applied, the final query returns twenty-seven rows. `npm run db:status` should show each migration as `APPLIED` or `PENDING`.

## Development Reset

`npm run db:reset` is destructive and drops the configured database. It requires `DB_ENV=development`, a database name ending in `_dev` or `_development`, and an exact typed confirmation. It refuses non-local hosts unless they are explicitly listed in `DB_ALLOWED_DEV_HOSTS`; do not allowlist a production host. It also requires `DB_ADMIN_USER` and `DB_ADMIN_PASSWORD` with permission to terminate connections, drop/create the target database, and grant the app role access. After reset, rerun `npm run db:migrate` and `npm run db:seed`.

For rollback during development, recreate the local development database with `npm run db:reset`, then rerun migrations and seeds. Migrations are forward-only; never roll back by editing an applied file.

## Troubleshooting

| Problem | Check and fix |
| --- | --- |
| Port in use | Another PostgreSQL service may be using `5432`. Stop the duplicate service or set `DB_PORT` to the server's actual port. |
| Authentication failed | Confirm `DB_HOST`, `DB_PORT`, `DB_NAME`, and `DB_USER`; reset the `hope_app` password with psql `\password hope_app`, then update local `.env`. |
| Permission denied | Confirm `hope_app` has `CONNECT` on `hope_dev` and `USAGE, CREATE` on its `public` schema. The reset command needs the separate administrator credentials. |
| Migration checksum mismatch | Restore the exact applied migration from version control. Never edit an applied migration; create a new numbered file for changes. |
| Wrong engine version | Install PostgreSQL 15 or newer and confirm the server (not just the `psql` client) version. The runner reports an error for older servers. |
| `psql` command not found | Add PostgreSQL's `bin` directory to `PATH`, open a new terminal, and retry `psql --version`. |
| `node` or `npm` command not found | Reinstall Node.js with its PATH option enabled, then open a new terminal and retry `node --version` and `npm --version`. |
| PowerShell blocks `npm.ps1` | Open Command Prompt as the VS Code terminal and rerun the documented `npm` commands. This avoids changing PowerShell's execution policy. |

## Team Rules

- Never edit or remove an applied migration; add a new forward-only migration.
- Keep one migration per pull request so schema changes are easy to review.
- Pull the latest main branch before choosing a migration number.
- If two branches choose the same number, the author whose PR merges first keeps it. The other author renames their still-unapplied file to the next available number after pulling main, updates references, and retests. Never rename an already-applied migration.
- Keep SQL portable within PostgreSQL 15+ and use the same migration history for local and shared integration databases.
- Never commit `.env`, passwords, plaintext credentials, or real personal data. Password hashes and reset-token hashes belong in application-managed user records, never plaintext.