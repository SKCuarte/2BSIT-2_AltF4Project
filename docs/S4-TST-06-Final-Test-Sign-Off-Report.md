# S4-TST-06: Final Test Sign-off Report

**Report date:** 2026-12-09

**Related issue:** [#184](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/184)

**Recommendation:** **BLOCKED - QA sign-off is not granted.**

## Executive summary

The available evidence does not support a final Sprint 4 test sign-off. The
latest-main selected automated suite has two failing tests, and the complete
regression could not be run against an integrated non-Production environment.
Live browser, database, RLS, and end-to-end module workflows therefore remain
unverified. Passing mocked tests and results from a stale local branch do not
close these gaps.

The detailed module-by-module evidence is in the [S4-TST-05 full regression
report](./S4-TST-05-Full-Regression-Report.md).

This is the Tester's evidence-based recommendation, not a release approval.
Only an authorized release decision-maker may approve a release.

## Scope and status

| Planned area | Status | Evidence / limitation |
| --- | --- | --- |
| Customers, Products, and Price History | Partially verified | Route and policy tests cover selected authorization behavior. Database price-as-of cases are documented in [S4-TST-01](./S4-TST-01-Sales-Price-As-Of-Test-Cases.md), but no live UI or database workflow was verified. |
| Human Resources and Job History | Partially verified; test failure open | Automated tests cover selected route and policy behavior. One latest-main policy test has a stale expectation; no live workflow was run. |
| Sales, payments, and customer balances | Blocked / incomplete | Sale-header work is in main, but sale-line creation #155, payment entry #156, and customer balances #159 remain dependencies. The price, payment, and balance SQL cases in [S4-TST-01](./S4-TST-01-Sales-Price-As-Of-Test-Cases.md) and [S4-TST-02](./S4-TST-02-Payment-and-Balance-Test-Cases.md) were not executed. |
| Reports | Blocked / incomplete | Report UI/API work #157 and #158 remains open. Product Master List and salary-visibility policy are unresolved; no report was verified end to end. See [S4-TST-03](./S4-TST-03-Report-Test-Cases.md). |
| User Management and access changes | Partially verified | Mocked route and policy tests cover selected account-state, role, rights, and approval paths. They do not prove live RLS, persistence, or browser behavior. |
| Integrated cross-module flow | Blocked / incomplete | Registration-to-approval-to-login has route-level evidence in [S4-TST-04](./S4-TST-04-End-to-End-Test-Report.md). Sale, payment, balance, and report steps remain unverified. |
| Soft-delete, restore, status/stamp, and sensitive data | Partially verified | Selected automated paths exist, but the complete database-backed role, restore, audit, stamp, and sensitive-field matrix was not run. |

## Tested revision and environment

- The isolated test tree was based on `22469d5c8657ea724a576eab480306fba6f17732`.
- The test tree's `origin/main` reference was
  `9cf4cae5ad122927e4de9e23939570fa0fc670d4`. Main has since advanced to
  `a00a0bba5e2e3060d1a6d701d865478748f168df` through docs-only PRs #273 and
  #274. Neither merge changed application or test code, so the recorded
  code-level results apply to the current main code.
- The test tree was not a deployed, integrated non-Production build. No
  disposable non-Production project or synthetic credentials were supplied.
- The local checkout used for the separate 494-test result was the older,
  dirty branch `feature/S3-TST-06-bug-fix-verification` at
  `4f3d61eb17bcd0c60667f74fb9c75d1330b2946f`; treat those results as secondary,
  not latest-main sign-off evidence.
- `web/.env.local` and `db/.env` were absent, `psql` was unavailable, and
  authenticated browser credentials were not provided. Playwright's target
  port 4173 was already occupied; no process was stopped or altered.

## Automated and environment-check results

| Command / check | Result |
| --- | --- |
| Latest-main `web/`: `npm.cmd run lint` | **PASS** |
| Latest-main `web/`: `node --test lib/authorization-routes.test.mjs lib/dashboard-policy.test.mjs` | **FAIL** - 156 passed, 2 failed |
| Latest-main `web/`: selected `lib/*.test.mjs` suite, excluding `root-startup.integration.test.mjs` | **FAIL** - 486 passed, 2 failed, 488 total. This is not a full-suite pass. |
| Stale local `web/`: `npm.cmd test` | **PASS** - 494 tests; not latest-main evidence |
| Stale local `web/`: `npm.cmd run lint` and `npm.cmd run build` | **PASS**; build emitted incomplete-configuration warnings. Not latest-main evidence. |
| Latest-main build | **NOT VERIFIED** - the isolated export's external `node_modules` junction was rejected by Next/Turbopack. |
| `npm.cmd run test:e2e` | **BLOCKED** - port 4173 was occupied; authenticated credentials/configuration were unavailable. |
| Database verification scripts | **NOT RUN** - no configured test database and no `psql` executable. |

The exact PowerShell command used for the selected latest-main suite, from its
`web/` directory, was:

```powershell
$files = Get-ChildItem -LiteralPath 'lib' -Filter '*.test.mjs' | Where-Object { $_.Name -ne 'root-startup.integration.test.mjs' } | ForEach-Object { Join-Path 'lib' $_.Name }
node --test $files
```

**Result:** **FAIL** - 486 passed, 2 failed, 488 total. The startup integration
test was excluded because the isolated export's external dependency junction
was rejected by the Next workspace.

### Latest-main test failures

These are test-maintenance failures, not confirmed user-facing product defects:

1. `authorization-routes.test.mjs`, **“Dashboard module page maps role grants
   to Customer, Product, and Price History controls”** fails because the test
   harness does not mock `@/components/sales-list`, which the dashboard page
   imports (`MODULE_NOT_FOUND`).
2. `dashboard-policy.test.mjs`, **“Job History rights are independent for
   Users and implicit for administrators”** expects an Admin with no explicit
   grant to have implicit Job History rights. The current policy grants those
   implicit rights to Superadmins; Admins and Users need explicit grants. Align
   the test fixture with policy rather than broadening access.

No separate product defect is confirmed by these failures. Fix the test mock
and stale expectation, then rerun the tests before treating the suite as a
release gate.

## Outstanding risks and disposition

- **Release-gating test failures:** two latest-main tests fail. Fix and rerun
  them, including the startup integration test, from a supported workspace.
- **Unverified authorization and data security:** mocked tests do not establish
  live RLS or direct-request allow/deny behavior. Run role-based UI and
  database checks with synthetic data in the designated non-Production
  environment.
- **Incomplete workflows:** sale-line, payment, balance, and report work
  remains blocked by #155-#159 and #157-#158 dependencies. Do not mark those
  flows passed based on route mocks or test-case documentation.
- **Environment/build gap:** latest-main build, authenticated browser smoke,
  database verification, and integrated regression remain outstanding.
- **Defect disposition:** no confirmed product defect was established by the
  available evidence. Keep unverified behavior and open implementation
  dependencies explicitly blocked; do not infer a pass.

## Sign-off recommendation and exit criteria

**Tester recommendation: BLOCKED / NOT SIGNED OFF.** Do not represent Sprint 4
as fully regression-tested or use this report as approval to release.

Reconsider QA sign-off only after all of the following are evidenced:

1. Correct both latest-main test failures and pass the complete test suite,
   including the real-server startup integration test.
2. Pass lint and build from a supported checkout of the tested revision.
3. Run browser smoke, database verification, and role-based RLS/direct-request
   checks against a designated non-Production build with synthetic data.
4. Complete and verify price-as-of, sale-line totals, payment, customer
   balance, reporting, restore, status/stamp, and sensitive-data scenarios.
5. Link confirmed product defects to issues with reproducible steps,
   expected/actual results, tested revision, environment, severity, and
   sanitized evidence; document the disposition of every blocker.

This report is a testing recommendation only. Release approval remains the
responsibility of the authorized decision-maker.
