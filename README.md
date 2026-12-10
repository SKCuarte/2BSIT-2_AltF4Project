# Hope, Inc. ERP

Hope, Inc. ERP is a web-based management system for organizing customer,
product, employee, and business data. This repository contains the Next.js
website, PostgreSQL schema and tooling, verification scripts, and project
documentation.

## Website overview

The website provides:

- Account registration, sign-in, password recovery, and account approval.
- Role- and permission-based access for Users, Admins, and Superadmins.
- Customer management.
- Product management and price history.
- Human Resources management for employees, jobs, and departments.
- User Management for eligible administrators, including account and rights
  administration.
- Protected dashboard areas for Sales and Reports.

The PostgreSQL schema and migrations also cover sales, sale details, payments,
balances, reports, audit logging, and historical records. Not every database
capability currently has a corresponding website screen or API; consult the
application and database documentation for current implementation details.

## Technology

- **Web:** Next.js, React, TypeScript, and Node.js.
- **Authentication and data platform:** Supabase Auth and PostgreSQL.
- **Database:** Numbered, forward-only SQL migrations, seeds, and verification
  scripts.

## Run the website locally

Prerequisites: Git, Node.js 22 or newer, and a Supabase project configured for
development.

1. Clone the repository and enter the web application:

   ```sh
   git clone https://github.com/SKCuarte/2BSIT-2_AltF4Project.git
   cd 2BSIT-2_AltF4Project/web
   ```

2. Install dependencies and create a local environment file:

   ```sh
   npm ci
   ```

   In PowerShell, create `.env.local` with:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   On macOS or Linux, use `cp .env.example .env.local`.

3. Configure the Supabase URL and public anon/publishable key, plus the
   server-only Supabase secret key. Add the application URL, approval-token
   secret, and SMTP settings when using approval notifications. See
   [`web/.env.example`](web/.env.example) for the variable names and
   [`web/README.md`](web/README.md) for authentication and authorization
   configuration.

4. Start the development server:

   ```sh
   npm run dev
   ```

   Open `http://localhost:3000`.

## Database setup

The root `package.json` contains PostgreSQL tooling; the website has its own
`web/package.json`. Follow [`db/README.md`](db/README.md) for database setup,
migrations, seeds, and verification.

Treat `db/migrations/` as the executable schema source of truth. Migrations are
forward-only; compare an existing database with the migrations before applying
them. Use a disposable local or development database for migration and reset
testing. Never run reset commands against a shared or production database
without confirming the target is disposable and explicitly approved.

[`docs/database/references/HopeDB_audit.sql.txt`](docs/database/references/HopeDB_audit.sql.txt)
is a legacy reference, not a migration or setup script. Do not execute it.

## Tests and checks

Run web commands from `web/`:

```sh
npm test
npm run lint
npx tsc --noEmit
npm run build
```

End-to-end tests use Playwright:

```sh
npm run test:e2e
```

They require the dedicated, non-production smoke-test credentials described in
`web/.env.example`. Do not use real user accounts for testing.

## Deployment

The Next.js application can be deployed through Vercel by importing this
repository and setting the project root directory to `web`. Configure the
required environment variables in the hosting provider; never commit
`.env.local`, database passwords, service-role/secret keys, SMTP credentials,
or approval-token secrets. Use separate Supabase projects and credentials for
production and preview/testing deployments.

Configure the deployed origin and authentication callback URLs in Supabase
Auth. See [`web/README.md`](web/README.md) for the detailed deployment,
registration, recovery, email, and authorization requirements.

The public homepage has search metadata and is listed in the generated sitemap.
Authenticated and other non-homepage routes inherit `noindex`; the sitemap is
limited to public content. After deployment, add the site to Google Search
Console and submit `/sitemap.xml` to request crawling.

## Project documentation

- [`docs/README.md`](docs/README.md) — index for design references, sprint
  records, testing, requirements, and legacy references.
- [`web/README.md`](web/README.md) — website behavior, configuration, and
  authorization.
- [`db/README.md`](db/README.md) — PostgreSQL development and migration
  workflow.
- [`docs/requirements/Acceptance-Criteria.md`](docs/requirements/Acceptance-Criteria.md)
  — project acceptance criteria.
- [`docs/testing/QA-Test-Plan.md`](docs/testing/QA-Test-Plan.md) — quality
  assurance plan.
