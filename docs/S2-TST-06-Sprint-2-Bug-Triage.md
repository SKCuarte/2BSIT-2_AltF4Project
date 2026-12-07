# S2-TST-06: Sprint 2 Bug Triage and Fix Verification

## Summary

At base commit `0a7a8fa`, no separately reported Sprint 2 bug issues were present in the Sprint 2 tracker, and the completed automated unit suite produced no confirmed product defects. No bug issue was created without a reproducible product failure.

This is not a Sprint 2 sign-off. Existing QA records identify live database and browser checks that have not been completed, so they could still uncover defects.

## Verification record

| Evidence | Result |
| --- | --- |
| Full web unit suite, from `web/`: `npm.cmd test` | PASS on the updated main baseline: 355 tests, 0 failures |
| GitHub Actions Web smoke tests on `0a7a8fa` | PASS: [run #47934498750](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47934498750) |
| GitHub Actions HOPE migrations on `0a7a8fa` | PASS: [run #47934498812](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47934498812) |
| Local browser tests with configured DEV settings, from `web/`: `npm.cmd run test:e2e -- --reporter=list` | 3 passed, 1 failed. Login and unauthenticated denial passed. The permission test expected `403` for a standard User but received `200`; a read-only role check confirmed the configured `SMOKE_TEST_EMAIL` account is an active Superadmin, for whom access is expected. This is a test-account mismatch, not a confirmed product defect. Re-run that case with the standard User account. No account credentials were recorded. |

The configured Superadmin's `200` response is consistent with the route policy, which allows Admin and Superadmin roles. The local permission result does not verify standard-User denial; CI's configured smoke workflow passed on the same application baseline. The local `.env.local` has no separate standard-User test-account variables, so set `SMOKE_TEST_EMAIL` and `SMOKE_TEST_PASSWORD` to the standard User account before rerunning this role-specific case.

## Existing Sprint 2 QA findings

| Issue | Finding | Status |
| --- | --- | --- |
| [#104](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/104) | Product and Price History automated API tests passed with mocks; live database and browser CRUD evidence is still absent. | QA evidence incomplete; no confirmed defect |
| [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) | Customer/Product soft-delete tests passed with mocks; live trigger, audit, child-row, and browser behavior remains unverified. | Open; no confirmed defect |
| [#106](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/106) | Permission matrix tests passed with mocked clients; live Supabase and browser verification was not run. | Closed; no confirmed defect in recorded tests |
| [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) | Open schema-reconciliation blocker affecting confidence in live Sprint 2 verification. | Not a bug report; requires DBA/team resolution |

The unresolved QA and schema items above are not being relabeled as defects. In particular, mocked tests and migration CI do not prove live RLS, triggers, audit fields, or data retention.

## Bug reporting and retest process

If isolated DEV or browser testing reproduces a defect:

1. File a separate issue using `.github/ISSUE_TEMPLATE/bug_report.md`.
2. Record reproducible steps, expected behavior, actual behavior, and relevant environment/log evidence; add the `Sprint 2` milestone.
3. Keep the issue open until the fix is retested and verified. Record the retest evidence before Sprint 2 sign-off.

## Exit criteria still outstanding

- Confirm an isolated DEV database and schema suitable for safe disposable test data.
- Complete the live database and browser verification recorded as outstanding in issue #105.
- File and retest any defects discovered by those checks.
- Do not treat this report or the passing mocked/CI checks as Sprint 2 sign-off.
