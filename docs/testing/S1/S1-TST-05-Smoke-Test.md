# S1-TST-05: Login and Dashboard Smoke Tests

## Scope

The Playwright suite is intentionally limited to two browser smoke cases:

1. The login page renders the sign-in heading, email and password fields, and Sign in button.
2. An approved test account can sign in, reach the Dashboard, and retain its authenticated session after a reload.

No registration, password recovery, logout, user-management, or role/permission behavior is covered. Local runs skip the authenticated case when its test email/password are not configured. CI fails instead of passing with that test skipped.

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
| `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` | Server-only test project key needed by server-side profile checks |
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

The Playwright config starts its own `next dev` server on `http://127.0.0.1:4173` and does not reuse an existing server. If that port is occupied, set `PLAYWRIGHT_PORT` to an available port. To run only one case:

```powershell
npx playwright test --grep "login page renders"
npx playwright test --grep "approved test account"
```

The second command requires `SMOKE_TEST_EMAIL`, `SMOKE_TEST_PASSWORD`, and all three Supabase variables. If the test-account credentials are absent, Playwright reports that case as skipped; that is not a successful authenticated run.

## Test cases

| ID | Preconditions | Steps | Expected result | Actual result |
| --- | --- | --- | --- | --- |
| SMOKE-LOGIN-01 — Render login page | Web app can start. Supabase credentials are not required to render `/login`. | 1. Open `/login`. 2. Locate the Sign in heading. 3. Locate the Email address and Password fields and Sign in button. | All four controls are visible and usable. | **Passed** in Chromium on the local dev server. |
| SMOKE-AUTH-01 — Sign in and open Dashboard | All five environment variables are set. Account is approved, Active, unblocked, and has completed password setup. | 1. Open `/login`. 2. Fill the fields using environment-provided test credentials. 3. Click Sign in. 4. Wait for `/dashboard` and its Dashboard heading. 5. Reload and verify the Dashboard remains accessible. | Login succeeds, the authenticated browser reaches the Dashboard, and its session remains valid after reload. No credential value is written to output. | **Skipped** in the recorded runs because test credentials were unset; no Supabase account was contacted. |

The implementation is [smoke.spec.ts](../../../web/tests/smoke.spec.ts); it does not print or assert against credential values. Screenshots, video, and traces are disabled to avoid recording credentials or session data.

## CI

The [Playwright smoke workflow](../../../.github/workflows/playwright-smoke.yml) runs for pull requests and pushes that change `web/**` or the workflow/report. It installs npm dependencies and Chromium, then runs `npm run test:e2e`.

Configure these Actions environment secrets in the GitHub Environment named `smoke-test`:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEY` (provide one)
- `SMOKE_TEST_EMAIL`
- `SMOKE_TEST_PASSWORD`

The smoke job targets the `smoke-test` GitHub Environment and requires all five secrets before running the suite. If any secret is missing, it fails with the names of the missing secrets (never their values). The authenticated test also fails in CI if its email or password is absent; local runs may skip that case when credentials are not configured. Use a dedicated non-production test account and an isolated Supabase project.

## Execution record

| Item | Result |
| --- | --- |
| Revision tested | Local uncommitted working tree based on PR commit `203a78d1bcc813c02630b399e394c315b89c8303` |
| Smoke command | `npm run test:e2e` from `web/` |
| Smoke result | **1 passed, 1 skipped, 0 failed** in 9.8 seconds; `SMOKE-AUTH-01` skipped because no test credentials were configured locally. |
| Manual verification | User reported that login and Dashboard navigation work. This was not a Playwright run and does not verify the dedicated test account or CI flow. |
| Framework update | Next.js and `eslint-config-next` are pinned to `16.4.6`; the lockfile is synchronized. |
| CI run `47419098482` | On commit `bc833c8e0d6d7cb59cf697d273d2dea2e3ca87a2`, the workflow completed with **1 passed, 1 skipped**. The login-page test passed; the authenticated test was skipped because `SMOKE_TEST_EMAIL` and `SMOKE_TEST_PASSWORD` were empty. This does not verify authentication or Dashboard access. This run predates the updated fail-fast workflow. |

### Cross-branch verification — 2026-12-05

The local Playwright smoke tests, using the uncommitted test changes based on PR head `bc833c8e0d6d7cb59cf697d273d2dea2e3ca87a2`, were pointed at `feature/s1-auth-revisions-pr` commit `350cf97f461226ce657f823e590f282d675dc8f3`.

| Case | Result |
| --- | --- |
| Login controls render | **Passed** in Chromium. |
| Approved test account signs in and reaches Dashboard | **Failed**: the browser remained on `/login` instead of reaching `/dashboard`. The cause was not established; no further login attempts were made. |
| Dashboard session remains valid after reload | **Not run** because sign-in did not reach the Dashboard. |

This was a local run against a separate branch, not a run of the committed PR head or CI workflow. Credentials and project values were not recorded. Verify the test account's credentials, approval/active/unblocked state, and password setup before retrying.

### Latest-main integration validation — 2026-12-05

The local working tree includes `main` commit `1611d1c8bd35e11a93a6c2eb962b478664171096` and the uncommitted PR smoke-test changes. These are local results, not CI results.

| Check | Result |
| --- | --- |
| Unit tests | `npm test` — **275 passed, 0 failed**. |
| Login-page smoke | `npx playwright test --grep 'login page renders its sign-in controls'` — **1 passed**. |
| Initial full smoke attempt | `npm run test:e2e` — **1 passed, 1 failed**; that attempt remained on `/login`. |
| Instrumented auth diagnostic | Login API returned **HTTP 200** and the browser reached `/dashboard`, then the test exposed an ambiguous Dashboard heading locator. The locator was corrected to require the exact heading. |
| Final corrected full smoke suite | `npm run test:e2e` — **2 passed** in Chromium, including sign-in, Dashboard loading, and successful Dashboard access after reload. |
| Lint | `npm run lint` — **passed**. |
| Production build | `npm run build` — **passed**. |
| Dashboard session persistence | **Passed**; the authenticated page remained on `/dashboard` with its exact Dashboard heading after reload. |
| GitHub smoke run `47523601605` on commit `87b33c85ad99a55af422320abe151b86ce7fa210` | **Failed before Playwright ran**: that commit did not bind the job to `smoke-test`, so environment-scoped secrets were unavailable. No browser tests ran in CI. |
| GitHub smoke run `47524129589` on commit `273c2744fe9149142f679969a68443e3395e6d7a` | **Failed before Playwright ran**: the job now targets `smoke-test`, but the environment secrets were still unavailable. No browser tests ran in CI. |
| GitHub smoke run `47524335615` on commit `7ddffd70ccdc433a72ed7a1b839ccfc436f11d6f` | **Failed before Playwright ran**: the job targeted `smoke-test`, but its required environment secrets were still empty. No browser tests ran in CI. |
| GitHub migration run `47523601471` on commit `87b33c85ad99a55af422320abe151b86ce7fa210` | **Passed**. |
| GitHub migration run `47524129585` on commit `273c2744fe9149142f679969a68443e3395e6d7a` | **Passed**. |
| GitHub smoke run `47524461148`, attempt 2, on PR head `bbd34cfa71db49b1ddbb94ccbe2017cc619071ab` | **Passed**: all five `smoke-test` environment secrets were available; the preflight, dependency installation, and Chromium installation passed; Playwright reported **2 passed, 0 failed**. |

The corrected local smoke suite and GitHub smoke run `47524461148` demonstrate successful authentication, Dashboard loading, and session persistence. Earlier runs that failed secret preflight remain historical results; the successful rerun confirms the `smoke-test` Environment secrets are now available. The PR still has existing changes-requested reviews, so obtain a fresh review before merging. Keep Issue #36 open until the PR is merged.
