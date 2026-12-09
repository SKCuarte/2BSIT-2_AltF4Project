# S4-TST-05: Full Regression Report

## Result summary

**Overall status: Partially verified; Sprint 4 sign-off is blocked.**

Issue [#183](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/183)
requires regression across every ERP module and a designated non-Production
environment. Automated tests provide broad mocked route, policy, and component
coverage, but the latest `main` baseline has two failing tests, and live
database/browser verification was unavailable. The passing tests do not prove
RLS behavior or a complete cross-module workflow.

Do not close #183 until the two test failures are resolved, the blocked
workflows are implemented, and the complete regression is run against an
integrated non-Production build.

## Revisions and environment

| Item | Evidence |
| --- | --- |
| Tested application revision | The isolated test tree used `22469d5c8657ea724a576eab480306fba6f17732`. `origin/main` subsequently advanced to `9cf4cae5ad122927e4de9e23939570fa0fc670d4` via docs-only PR #273; no application or test code changed, so the recorded code-level results apply to the current main code. |
| Local working tree | Branch `feature/S3-TST-06-bug-fix-verification` at `4f3d61eb17bcd0c60667f74fb9c75d1330b2946f`; it contains pre-existing uncommitted tester changes and is older than the tested source revision. Results from this tree are not a substitute for latest-main verification. |
| Runtime | Windows, Node.js `v24.22.1`. |
| Application/database configuration | `web/.env.local` and `db/.env` are absent; no disposable non-Production project or synthetic credentials were supplied. `psql` is unavailable. |
| Browser environment | Playwright targets `http://127.0.0.1:4173`, which was already occupied. Authenticated tests also require `SMOKE_TEST_EMAIL` and `SMOKE_TEST_PASSWORD`, which were unavailable. |

## Regression coverage

| Area / acceptance criterion | Evidence and result |
| --- | --- |
| Customers, Products, and Price History | Unit/route tests cover guarded reads and writes, action-specific rights, and price history policy. Database price-as-of cases are documented in [S4-TST-01](./S4-TST-01-Sales-Price-As-Of-Test-Cases.md), but were not rerun because no database environment or `psql` was available. No live UI/database workflow was verified. |
| Human Resources and Job History | The automated suite covers HR routes, action-specific permissions, soft-delete/restore guards, and Job History behavior. Latest-main suite results include a stale Job History policy assertion described below. No database or browser verification was performed. |
| Sales, payments, and balances | Sale-header work from [PR #271](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/271) is in `main`. Sale-line creation #155, payment entry #156, and customer balances #159 remain dependencies. Price, payment, and balance SQL cases are documented in [S4-TST-01](./S4-TST-01-Sales-Price-As-Of-Test-Cases.md) and [S4-TST-02](./S4-TST-02-Payment-and-Balance-Test-Cases.md); they were not executed in this environment. |
| Reports | Query cases and known gaps are recorded in [S4-TST-03](./S4-TST-03-Report-Test-Cases.md). Report UI/API work #157/#158 remains open; Product Master List and salary visibility policy are unresolved. No report was run end to end. |
| User Management and access changes | Route and policy tests cover account states, role/right enforcement, approval flows, and fail-closed behavior. These use mocked clients and do not establish live RLS, persistence, or browser behavior. |
| Soft-delete, restore, status/stamp, and sensitive data | Existing unit tests exercise selected authorization, restore, status, and response-shaping paths. A complete database-backed audit, stamp, and sensitive-field matrix remains unverified. |
| Integrated cross-module flow | The registration-to-approval-to-login lifecycle has route-level evidence in [S4-TST-04](./S4-TST-04-End-to-End-Test-Report.md). Sale, payment, balance, and report steps remain blocked by missing implementations and environment access. |

## Automated checks

| Command and scope | Result |
| --- | --- |
| From the current local `web/`: `npm.cmd test` | **PASS** — 494 tests. This was the stale local branch with pre-existing uncommitted changes, not `origin/main`. |
| From the current local `web/`: `npm.cmd run lint` | **PASS**. |
| From the current local `web/`: `npm.cmd run build` | **PASS** — emitted expected incomplete-configuration warnings because local server configuration is absent. |
| From the isolated latest-main `web/`: `npm.cmd run lint` | **PASS**. |
| From the isolated latest-main `web/`: `node --test lib/authorization-routes.test.mjs lib/dashboard-policy.test.mjs` | **FAIL** — 156 passed, 2 failed. Both failures are described below. |
| From the isolated latest-main `web/`: `$files = Get-ChildItem -LiteralPath 'lib' -Filter '*.test.mjs' | Where-Object { $_.Name -ne 'root-startup.integration.test.mjs' } | ForEach-Object { Join-Path 'lib' $_.Name }; node --test $files` | **FAIL** — 486 passed, 2 failed, 488 total. The real-server startup integration test was excluded because the isolated export used a dependency junction outside the Next workspace; this is not a full-suite pass. |
| Latest-main build | **Not verified** — the isolated export's external `node_modules` junction was rejected by the Next/Turbopack workspace. The local-branch build result above is not evidence for latest `main`. |
| `npm.cmd run test:e2e` | **Blocked** — Playwright could not start because port 4173 was occupied. No process was stopped or altered. Authenticated tests also lacked credentials/configuration. |
| Database verification scripts | **Not run** — no configured test database and no `psql` executable. |

The latest-main automated failures are test-maintenance issues, not confirmed
user-facing product defects:

1. `authorization-routes.test.mjs` test **“Dashboard module page maps role
   grants to Customer, Product, and Price History controls”** fails because the
   test harness does not mock `@/components/sales-list`, which the dashboard
   module page now imports. The failure is `MODULE_NOT_FOUND`; it does not
   demonstrate an authorization bypass or a broken Sales workflow.
2. `dashboard-policy.test.mjs` test **“Job History rights are independent for
   Users and implicit for administrators”** expects an Admin with no explicit
   grant to have implicit Job History rights. The current policy grants those
   implicit rights to Superadmins; Admins and Users require explicit grants.
   The test expectation/fixture is stale and should be aligned with the policy,
   not used to broaden access. The local worktree contains uncommitted
   Job-History test updates; they were not used as latest-main evidence.

No separate product defect was filed for either failure because neither
reproduces a confirmed user-facing defect. Fix the test mock and policy test
fixture before relying on the suite as a release gate.

## Required follow-up

1. Correct both latest-main test failures, then rerun the complete suite,
   including the real-server startup integration test, from a normal supported
   workspace.
2. Run lint, build, browser smoke/permissions, and database verification
   against one designated non-Production build with synthetic data.
3. Complete and verify the sale-date price, sale-line total, payment,
   customer-balance, and report flows; keep #155–#159 dependencies visible.
4. Capture role-based UI and direct-request allow/deny evidence, including
   rights changes taking effect, restore behavior, status/stamp handling, and
   sensitive-data restrictions.
5. Link confirmed product failures to defect issues with reproducible steps,
   expected/actual results, tested build, environment, severity, and sanitized
   evidence. Keep unresolved policy cases blocked rather than inferring
   behavior.

## Outcome

The report records available automated evidence and identifies two
latest-main test failures. Cross-module application behavior, live database
security, browser flows, and the integrated non-Production run remain
unverified. Issue #183 should remain open.
