# S3-TST-03: Job History Test Cases

## Scope and implementation status

This plan tracks [#175](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/175). Job History add/edit/list/soft-delete/restore APIs and the Employee profile Job History component are implemented on the tested `main` revision. These tests cover effective-date rules, salary validation, record preservation, and timeline/current-assignment behavior.

The database cases execute only in the isolated `hope_test_development` CI database and wrap all fixture changes in a transaction that rolls back. The application API tests use mocked access/database dependencies; they do not claim live browser or production-data coverage.

Salary visibility and HR permission-matrix test cases are explicitly out of scope for this issue and remain with S3-TST-04.

## Approved behavior

- Job History salary is `NUMERIC(10,2)`, may be zero, and must not be negative, exceed `99,999,999.99`, or have more than two fractional digits.
- Employee, Job, and Department references for a new/edit assignment must be valid and active according to the management RPC.
- No more than one active Job History record may exist for an Employee and effective date. Different Employees may use the same effective date.
- The stored primary key is `(empno, jobcode, effdate)`. An inactive row does not block a different Job code on the same Employee/effective date, but the same key cannot be inserted again while the inactive row is retained.
- Delete is soft-delete: the row remains, becomes Inactive/deleted, and records the acting user in its stamp/audit trail.
- The current assignment is the latest active record whose effective date is today or earlier. Future and deleted rows are not current. The history timeline is ordered newest effective date first.

## Test cases

Results below distinguish mocked API tests from database verification. PostgreSQL cases added here are not reported as passed until the migration workflow executes them.

| ID | Scenario and expected result | Coverage |
| --- | --- | --- |
| JH-01 | Add a valid assignment, edit its Job/Department/effective date/salary, and persist the expected values. | API/RPC payload test **passed locally**; transactional RPC verification exists and is **pending CI**. |
| JH-02 | Reject missing/invalid required salary input and invalid Employee, Job, or Department references; surface a conflict response for invalid references. | API validation and `23503` mapping tests **passed locally**; new transactional reference checks are **pending CI**. |
| JH-03 | Accept salary `0`; reject a negative value, out-of-range value, and more than two decimal places. | API salary tests **passed locally**; new transactional RPC checks are **pending CI**. |
| JH-04 | Reject a second active record for the same Employee/effective date; allow different Employees to share a date; preserve an inactive record while reusing its date only with a different Job key. | Existing `jobhistory_active_effective_date_verification.sql` and management RPC verification are **pending CI**. |
| JH-05 | Delete then restore a row; verify it is not physically removed, status/deletion flags and stamp change correctly, other fields remain intact, and conflicts block restore. | Existing `jobhistory_management_verification.sql` transactional checks are **pending CI**. |
| JH-06 | Exclude future/deleted history from current assignment; allow a record effective today; choose the newest eligible date. | Current-assignment helper and API boundary tests **passed locally**; the as-of-date SQL check is **pending CI**. |
| JH-07 | Return timeline records in descending effective-date order, including future and deleted records where requested, separately from current-assignment selection. | New Job History API test with ordered mocked query results **passed locally**. |

## Execution evidence

| Command or check | Result |
| --- | --- |
| `node --test lib/job-history-management.test.mjs` from `web/` | **Passed: 11 tests, 0 failures.** |
| `npm.cmd test` from `web/` | **Passed: 474 tests, 0 failures.** |
| `npm.cmd run lint` from `web/` | **Passed.** |
| `npm.cmd run build` from `web/` | **Passed.** |
| HOPE migration workflow (`jobhistory_active_effective_date_verification.sql`, `jobhistory_management_verification.sql`, `employee_current_job_verification.sql`) | **Blocked / not run on this branch.** Current `main` contains two `046_` migration files, while `db/scripts/db.js` rejects duplicate migration numbers. The workflow expects Job History management and lowercase-HR RLS as migrations `047` and `048`, respectively, but the committed files are currently `046_jobhistory_management.sql` and `047_lock_down_lowercase_hr_tables.sql`. The latest main migration workflow run also failed. Migration filenames were left unchanged to respect the project rule that applied migrations are immutable. |
| Live browser/database checks | Not performed; browser interactions and mutation tests use isolated/mocked CI coverage. |

## Result and exit criteria

No Job History feature behavior changes are included; this adds QA coverage for existing behavior. Local API tests, the full web suite, lint, and build pass. Keep #175 open until the migration-number mismatch is resolved, PostgreSQL verification passes, and the PR is reviewed and merged. Do not mark salary visibility or the HR permission matrix complete here; they belong to S3-TST-04.
