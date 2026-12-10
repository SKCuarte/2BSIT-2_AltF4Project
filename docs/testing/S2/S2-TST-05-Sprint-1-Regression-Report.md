# S2-TST-05: Sprint 1 Regression Report

## Objective

Re-run Sprint 1 authentication, registration, User Management, and role-based access coverage after the Sprint 2 changes merged to `main`.

## Tested revision and scope

The local regression suite ran in an isolated worktree based on `main` commit `433b454` (merged PR #214). The pending PR #216 is test/documentation-only and does not change application code; its successful smoke workflow is recorded separately below.

| Area | Automated coverage | Result and boundary |
| --- | --- | --- |
| Login and account state | Authentication policy and protected-route tests cover approved, Pending, blocked, and incomplete-setup accounts. Playwright smoke covers login-page rendering, approved account sign-in, Dashboard navigation, and session persistence after reload. | Unit tests passed; CI Playwright smoke passed. |
| Registration defaults | Manual registration creates a regular User profile with `approval_status: Pending`. The registration-route regression test verifies the server writes only the `app_user` profile and makes no `user_permission` table call, so registration creates no default grants. Dashboard policy tests verify Users with no grants receive no module rights. | Mocked route/database and policy tests passed; no live database registration was performed. |
| User Management and RBAC | Unit tests cover authenticated role/grant checks, role changes, user provisioning, permission updates, and authorization failures. Playwright covers unauthenticated API denial and a standard User's API/UI denial. | Unit tests and CI Playwright smoke passed. Admin User Management CRUD was not exercised in a live browser. |
| Main Dashboard and sidebar | Unit tests verify role-aware dashboard shortcuts/tiles and sidebar entries, including User Management visibility and implicit Admin/Superadmin module access. | Mocked component/policy tests passed; no manual role-account browser matrix was run. |

## Execution record

| Item | Result |
| --- | --- |
| Base revision | `433b454` (`main`, includes merged PR #214) |
| Execution date / local runtime | 2026-12-08 / Windows, Node.js `v24.22.1` |
| Full unit suite | From `web/`: `npm.cmd test` — PASS (352 tests, 0 failures, 0 skipped; mocked clients) |
| Targeted lint | From `web/`: `npm.cmd run lint -- lib\manual-registration-route.test.mjs` — PASS |
| Playwright smoke | GitHub Actions `smoke` job [run 47931168514](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47931168514) on PR #216 head `a72bb68` (based on `433b454`) — PASS (4 tests, 0 failures). The job's secret preflight passed; credentials are not included here. |
| Live database mutation / manual registration | Not run |
| Manual Admin browser workflow | Not run |

The Playwright result is a CI browser run using the configured smoke-test environment. The full unit suite uses mocks and does not prove live database persistence, RLS behavior, or Admin CRUD in the browser.

## Focused regression added

[manual-registration-route.test.mjs](../../../web/lib/manual-registration-route.test.mjs) now invokes the real registration service through a mocked Supabase client and verifies that registration inserts a Pending `app_user` profile without inserting or calling `user_permission`. This guards against accidentally assigning default rights during public registration.

## Exit criteria

The automated regression coverage and report are complete. Keep issue #108 open until this PR is peer-reviewed and merged. If the team requires live verification of registration, User Management CRUD, or role-specific dashboard rendering, perform it against an isolated development environment with disposable accounts and record the results before closing the issue.
