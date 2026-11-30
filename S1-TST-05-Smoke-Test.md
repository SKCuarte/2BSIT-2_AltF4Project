# S1-TST-05: Login and Dashboard Smoke Tests

## Scope

The Playwright suite contains two browser smoke cases:

1. The login page renders the sign-in heading, email and password fields, and Sign in button.
2. An approved test account can sign in and reach the Dashboard.

The authenticated case is skipped if its test email/password are not configured. A skipped case is not a successful authentication test.

## Tested environment

| Item | Recorded value |
| --- | --- |
| Branch | `S1-TST-05]-Automated-smoke-test-login-and-main-page` |
| Base commit | `3ee0c06aee9f6b28fd9f5b3ee1f6b2cfb29ca0aa`; tested with the local changes described below |
| Runtime | Windows; Node.js `v24.22.1` |
| Framework | Next.js and `eslint-config-next` `16.4.6` |
| Browser | Chromium downloaded by Playwright |
| Server | Local `next dev` at `http://127.0.0.1:3000` |

## Requirements

- Node.js 20 or newer and npm.
- A disposable Supabase development/test project for the authenticated case.
- A dedicated test account that is approved, Active, unblocked, and has completed password setup. The account must not require a password change on next sign-in.
- Do not use production accounts. Do not commit credentials, session cookies, API keys, or `.env.local`.

The local app uses the following environment variables:

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Test Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Test project's public anon/publishable key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only test project key needed by server-side profile checks |
| `SMOKE_TEST_EMAIL` | Email for the dedicated approved test account |
| `SMOKE_TEST_PASSWORD` | Password for the dedicated approved test account |

For local use, place these values in `web/.env.local` or provide them through a secure environment-variable manager. `web/.env.local` is ignored by Git. Never use a service-role key in browser code or expose credentials in test output.

## Install and run

From the repository root:

```powershell
Set-Location web
npm ci
npx playwright install chromium
npm run test:e2e
```

The Playwright config starts `next dev` on `http://127.0.0.1:3000`. To run only one case:

```powershell
npx playwright test --grep "login page renders"
npx playwright test --grep "approved test account"
```

The second command requires `SMOKE_TEST_EMAIL`, `SMOKE_TEST_PASSWORD`, and all three Supabase variables. If the test credentials are absent, Playwright reports that case as skipped. Configure a test-only identity before treating the authenticated smoke case as covered.

## Test cases

| ID | Preconditions | Steps | Expected result | Actual result |
| --- | --- | --- | --- | --- |
| SMOKE-LOGIN-01 — Render login page | Web app can start. Supabase credentials are not required to render `/login`. | 1. Open `/login`. 2. Locate the Sign in heading. 3. Locate the Email address and Password fields and Sign in button. | All four controls are visible and usable. | **Passed** in Chromium on the local dev server. |
| SMOKE-AUTH-01 — Sign in and open Dashboard | All five environment variables are set. Account is approved, Active, unblocked, and has completed password setup. | 1. Open `/login`. 2. Fill the fields using environment-provided test credentials. 3. Click Sign in. 4. Wait for `/dashboard` and its Dashboard heading. | Login succeeds and the authenticated browser reaches the Dashboard. No credential value is written to output. | **Skipped** in the recorded run because test credentials were intentionally unset; no Supabase account was contacted. |

The implementation is [smoke.spec.ts](web/tests/smoke.spec.ts); it does not print or assert against credential values. Screenshots, video, and traces are disabled to avoid recording credentials or session data.

## CI

The [Playwright smoke workflow](.github/workflows/playwright-smoke.yml) runs for pull requests and pushes that change `web/**` or the workflow/report. It installs npm dependencies and Chromium, then runs `npm run test:e2e`.

Configure these repository Actions secrets to run the authenticated case in CI:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SMOKE_TEST_EMAIL`
- `SMOKE_TEST_PASSWORD`

Without `SMOKE_TEST_EMAIL` and `SMOKE_TEST_PASSWORD`, CI still runs the login-page smoke test and reports the authenticated test as **skipped**. A green workflow in that configuration does not prove successful authentication. Use only a dedicated test account in a non-production Supabase project.

## Execution record

| Item | Result |
| --- | --- |
| Branch and revision | PR branch at `3ee0c06aee9f6b28fd9f5b3ee1f6b2cfb29ca0aa`, tested with the uncommitted changes in this PR worktree |
| Smoke command | `npm run test:e2e` from `web/` |
| Smoke result | **1 passed, 1 skipped, 0 failed** in 21.8 seconds. `SMOKE-AUTH-01` skipped because no credentials were configured. |
| Unit command/result | `npm test` from `web/`: **78 passed, 0 failed** |
| Framework update | Next.js and `eslint-config-next` were updated from `16.4.3` to `16.4.6` after `16.4.3` stopped the build with `SecurityFatalError`. |
| CI result | Workflow added; hosted CI has not yet run. Configure the five listed Actions secrets to run the authenticated case. |
