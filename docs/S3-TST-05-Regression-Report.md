# S3-TST-05: Sprint 1–2 Regression Report

## Objective

Re-run Sprint 1 and Sprint 2 regression coverage after Sprint 3 changes, without
using production accounts or data.

## Execution record

| Item | Result |
| --- | --- |
| Date | 2026-12-09 |
| Base commit | `bb1ff7f59454b31007e296d449e98664e28e673a` |
| Tested tree | Working tree at the base commit, including pre-existing uncommitted Job History authorization changes |
| Full web suite | From `web/`: `npm.cmd test` — PASS (494 tests, 0 failures, 0 skipped; mocked clients) |
| Lint | From `web/`: `npm.cmd run lint` — PASS |
| Production build | From `web/`: `npm.cmd run build` — PASS; reported incomplete administrator-route, approval-status, and dashboard configuration because server environment configuration is unavailable |
| Default Playwright run | `npm.cmd run test:e2e` — BLOCKED before tests started because port 4173 was already occupied |
| Isolated Playwright run | Temporary local config on port 4174: 1 passed, 1 failed, 2 skipped. The login page rendered. Authenticated tests skipped because smoke-test credentials were unset. The unauthenticated User Management API test expected 401 but received 503 because Supabase server configuration was absent. |

## Coverage and limits

| Area | Automated result | Boundary |
| --- | --- | --- |
| Registration, approval, login state, password setup/recovery | Related helper, route, and policy tests passed in the full web suite. | No registration, approval, login/logout, or email-based password recovery was performed with live accounts. |
| User Management, rights, dashboard access | Related route, role/grant, and UI policy tests passed in the full web suite. | No live role-account browser matrix was run. The browser API check could not verify the configured 401 path without server credentials. |
| Customer and Product listing, mutations, soft-delete/restore, and price history | Related API, component, and policy tests passed in the full web suite. | Tests use mocked clients; no live persistence or database RLS check was performed. |
| Server-side authorization | Mocked route tests covering authentication, role, grant, and account-state decisions passed. | Live Supabase/RLS behavior remains unverified. |

The 503 observed in the isolated Playwright run is the application's fail-closed
response when its Supabase server configuration is missing; the administrator
guard checks configuration before it can check authentication. It is not evidence
of an authorization bypass and was not filed as a product defect. The expected
401 response must be verified in the designated, configured non-Production
environment.

## Outcome

Automated regression coverage passed, but issue #177 is **not complete**. The
required non-Production environment, disposable test accounts, and test email
delivery are not configured here. Keep the end-to-end account, role, and live
database/RLS scenarios blocked until those are available; record their results
and link any reproducible product failures to defect issues. This report is not
a substitute for the issue's required peer-reviewed PR merged into `main`.
