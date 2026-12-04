# S1-TST-05: Login and Dashboard Smoke Tests

## Scope

The Playwright suite is intentionally limited to two browser smoke cases:

1. The login page renders the sign-in heading, email and password fields, and Sign in button.
2. An approved test account can sign in and reach the Dashboard.

No registration, password recovery, logout, user-management, or role/permission behavior is covered. The authenticated case is skipped if its test email/password are not configured; a skipped case is not a successful authentication test.

## Tested environment

| Item | Recorded value |
| --- | --- |
| Branch | `S1-TST-05]-Automated-smoke-test-login-and-main-page` |
| Base commit | `203a78d1bcc813c02630b399e394c315b89c8303`; tested with the local changes described below |
| Runtime | Windows; Node.js `v24.22.1` |
| Framework | Next.js and `eslint-config-next` `16.4.6` |
| Browser | Chromium downloaded by Playwright |
| Server | Playwright-managed `next dev` at `http://127.0.0.1:4173` |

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

The Playwright config starts its own `next dev` server on `http://127.0.0.1:4173` and does not reuse an existing server. To run only one case:

```powershell
npx playwright test --grep "login page renders"
npx playwright test --grep "approved test account"
```

The second command requires `SMOKE_TEST_EMAIL`, `SMOKE_TEST_PASSWORD`, and all three Supabase variables. If the test-account credentials are absent, Playwright reports that case as skipped; that is not a successful authenticated run.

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

The workflow runs the smoke suite without requiring secrets. If `SMOKE_TEST_EMAIL` or `SMOKE_TEST_PASSWORD` is absent, Playwright skips the authenticated case and reports it as skipped. A green run in that configuration verifies only the login-page rendering; it does not demonstrate successful authentication or Dashboard access. Configure all five repository Actions secrets to run the authenticated case, using a dedicated non-production test account.

## Execution record

| Item | Result |
| --- | --- |
| Revision tested | Local uncommitted working tree based on PR commit `203a78d1bcc813c02630b399e394c315b89c8303` |
| Smoke command | `npm run test:e2e` from `web/` |
| Smoke result | **1 passed, 1 skipped, 0 failed** in 9.8 seconds; `SMOKE-AUTH-01` skipped because no test credentials were configured locally. |
| Manual verification | User reported that login and Dashboard navigation work. This was not a Playwright run and does not verify the dedicated test account or CI flow. |
| Framework update | Next.js and `eslint-config-next` are pinned to `16.4.6`; the lockfile is synchronized. |
| CI result | Previous run `47417329868` failed at the now-removed secrets check before Playwright ran. The next run will execute the login-page test; without test credentials, the authenticated case will be skipped. |

This local run does not demonstrate successful authentication. Do not mark the authenticated test complete or merge until a committed revision passes both smoke cases in CI with the dedicated non-production test account.
