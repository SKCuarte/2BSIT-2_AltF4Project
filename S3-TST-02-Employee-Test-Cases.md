# S3-TST-02: Employee Test Cases

## Scope and implementation status

This plan tracks [#174](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/174). The Employee list/search implementation from [#148](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/148) is merged. At the `main` revision used for this test work:

- The application has a GET `/api/employees` route and Employee list UI.
- Employee create/edit from [#149](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/149), soft-delete/restore and separation-date management from [#150](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/150), and the profile from [#152](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/152) are not implemented.
- There is no checked-in Student Guide. The database field limits and date constraints below come from `db/migrations/001_hope_base_structure.sql`; API/form-specific validation cannot be claimed until those flows exist.

The current list tests are mocked route/component tests, not browser tests against a live database. Database constraint checks run against the disposable PostgreSQL instance in the HOPE migration workflow. No live or production records are used.

## Safe test data and prerequisites

- Use only the isolated CI database or a confirmed development/test project. Never run mutation cases against production or an unconfirmed shared database.
- The database verification reserves Employee IDs `QA001`–`QA008` within a transaction that rolls back.
- Browser create/edit, deactivation/restore, and profile cases require the corresponding implementation, an isolated database, and authorized test accounts.
- Job-history/salary cases belong to S3-TST-03; HR permission-matrix cases belong to S3-TST-04.

## Test cases

Status definitions: **Pass — mocked** means the test ran against mocked API data, not a live database. **Pass — schema CI** means the PostgreSQL verification script ran against the disposable migration database. **Blocked / not run** means the application flow is not implemented; it is not a pass.

### Employee list

| ID | Scenario and steps | Expected result | Result |
| --- | --- | --- | --- |
| EMP-LIST-01 | As a User, load the list and search an Employee ID, first name, and last name. | Search is case-insensitive, matches any supported field, and returns only matching Active Employees. | **Pass — mocked API test.** ID, first-name, last-name search, and a combined no-match search are covered. |
| EMP-LIST-02 | As Admin/Superadmin, request Active, Inactive, and All. As User, request Inactive and All directly. | Admin/Superadmin receive the selected records and counts; User receives Active records only and 403 for restricted filters. | **Pass — mocked API test.** Restricted User requests make no data query. |
| EMP-LIST-03 | Inspect field projection by role. | User responses omit status/stamp; administrative responses include them. Salary and job-history fields are absent. | **Pass — mocked API test.** |
| EMP-LIST-04 | Inspect Employee `sep_date` independently of record status. Include an Active row with a separation date and an Inactive row without one. | Search/filter uses record status, not whether `sep_date` is NULL; displaying or changing `sep_date` must not itself determine status. | **Pass — mocked API test** for Active-with-separation-date; **schema CI check added** for both status/date combinations. |
| EMP-LIST-05 | Inspect loading, empty, no-match, and error states. | Each state is clear; errors do not look like successful empty results. | **Pass — static component test.** Live browser behavior not run. |

### Field constraints

| ID | Scenario and steps | Expected result | Result |
| --- | --- | --- | --- |
| EMP-FIELD-01 | Insert the maximum-length Employee ID (5 characters) and first/last names (15 characters each); use both supported gender values and an optional blank birth date. | Boundary values are accepted; nullable birth date is accepted. | **Passed — PostgreSQL CI verification.** Form/API boundary behavior is blocked by #149. |
| EMP-FIELD-02 | Attempt duplicate and overlength Employee IDs; overlength first/last names; unsupported gender/status; missing hire date. | Database rejects duplicate IDs and invalid values. Form/API returns clear field-level validation once implemented. | **Passed — PostgreSQL CI verification.** Form/API behavior is blocked by #149. |
| EMP-FIELD-03 | Attempt a separation date before hire date; then set a valid separation date on an Inactive row. | Earlier separation date is rejected; setting a valid date does not implicitly alter `status`. | **Passed — PostgreSQL CI verification.** User-facing date validation/edit behavior is blocked by #150. |

### Create, edit, soft-delete/restore, and profile

| ID | Scenario and steps | Expected result | Result |
| --- | --- | --- | --- |
| EMP-CREATE-01 | Create a valid Employee, then try duplicate ID, blank/overlength values, invalid gender, and missing hire date through the form and API. | Valid create succeeds once; invalid create gives clear feedback and creates no row. | **Blocked / not run:** create form and mutation API are not implemented (#149). |
| EMP-EDIT-01 | Edit permitted fields; try changing Employee ID and invalid field/date values. | Editable values persist; ID remains immutable; invalid updates are rejected. | **Blocked / not run:** edit form and mutation API are not implemented (#149). |
| EMP-STATUS-01 | Deactivate and restore an Employee with and without related records; inspect status, stamp, separation date, and related rows. | Lifecycle is soft-delete/restore only; status/stamp update, while `sep_date` and related records remain unchanged. | **Blocked / not run:** lifecycle/restore API and UI are not implemented (#150). |
| EMP-PROFILE-01 | Open an Employee profile; inspect name, hire/separation dates, and the empty profile state. | Profile identifies the selected Employee, shows permitted fields, and handles no profile/history clearly. | **Blocked / not run:** profile route/UI is not implemented (#152). Job-history details and salary remain out of scope here. |

## Execution evidence

| Command or check | Result |
| --- | --- |
| `node --test lib/employee-list.test.mjs` from `web/` | **Retested 2026-12-09: passed, 5/5.** |
| `npm.cmd test` from `web/` | **Retested 2026-12-09: 423 passed, 2 unrelated failures.** Department ADD returned 400 instead of expected 201 (`lib/authorization-routes.test.mjs:877`); Job migration test references missing `db/migrations/038_job_crud_rpc.sql` (`lib/job-crud.test.mjs:125`). Employee tests passed. |
| `npm.cmd run lint` from `web/` | **Retested 2026-12-09: passed.** |
| `npm.cmd run build` from `web/` | **Passed in the previous local validation; no source changes since then.** |
| `psql -h localhost -U postgres -d hope_test_development -v ON_ERROR_STOP=1 -f db/verification/employee_validation_verification.sql` | **Passed in GitHub Actions** on PR #235 (HOPE migrations `verify` job, 2026-12-08). Local PostgreSQL client is unavailable. |
| GitHub Actions Web smoke tests | **Failed** on PR #235 (2026-12-08): `tests/permissions.spec.ts` expected `/dashboard` after sign-in but remained at `/login`; server log also reports `PGRST205` for missing `user_module_access`. This is an existing authenticated smoke/permission setup issue, not Employee CRUD coverage. |
| Browser CRUD/profile and live database verification | Not run: the required UI/API flows do not exist on the tested `main` revision. |

## Result and exit criteria

Employee list behavior has mocked test coverage. The PostgreSQL migration workflow now includes transactional boundary/constraint checks for schema-supported Employee fields and the independence of `sep_date` from status. Create/edit, soft-delete/restore, and profile cases remain unverified until #149, #150, and #152 are implemented. Keep those results marked **Blocked / not run** and do not close #174 as fully executed until the relevant flows are available and tested.
