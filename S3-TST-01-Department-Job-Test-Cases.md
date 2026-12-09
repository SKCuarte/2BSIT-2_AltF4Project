# S3-TST-01: Department and Job Test Cases

## Scope and requirements

This plan covers the Department and Job list, validation, CRUD, soft-delete/restore, related-record preservation, and server-side authorization requirements in [#173](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/173).

Requirements are taken from the merged implementation issues:

- [#146](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/146): Department code is unique and at most 5 characters; department name is required and at most 20 characters.
- [#147](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/147): Job ID is unique and at most 5 characters; job title is required and at most 20 characters.

The app names these fields `department_code`, `department_name`, `job_code`, and `job_description`; these map to the HOPE schema's `deptcode`, `deptname`, `jobcode`, and `jobdesc`.

The repository does not contain an applicable Hope ERP Student Guide. The current implementation uses Department module access and HR module access for listing; Users see active rows, Admins/Superadmins can view inactive rows, and restore is Admin/Superadmin-only using the existing Delete right. No separate Department/Job View or Restore rights are added. Treat this as the current implementation policy, not as verified Student Guide behavior; get product/DBA confirmation if that policy is disputed.

## Safe test data and prerequisites

- Use only an isolated development/test database and accounts. Do not run mutation cases against production or an unconfirmed shared database.
- Before creating a row, confirm the proposed ID is unused. Suggested examples: Department `D-901` and Job `J-901`.
- Use distinct User accounts for module-only access, each Add/Edit/Delete right, no module access, Admin, and Superadmin.
- Prepare an inactive Job History reference for each parent-preservation case.
- For the browser and database mutation cases, configure a confirmed test Supabase project and valid test accounts first.

## Test cases

Status definitions: **Pass** means the stated test ran successfully; **Fail** means actual behavior disagreed with the cited requirement; **Not run** means no runtime evidence is available. Unit-mock and CI schema results are identified separately from browser/live-database results.

### Department

| ID | Scenario and steps | Expected result | Result |
| --- | --- | --- | --- |
| DPT-LIST-01 | As a User with Department module access, load the list, search an ID and a name, and select Active. | Active rows only; ID/name searches return matching rows; empty results have a clear message. | **Partial pass — mocked API test** covers active rows and name search. Browser, ID search, and empty state not run. |
| DPT-LIST-02 | As Admin/Superadmin, filter Active, Inactive, and All; inspect status and stamp. As a User, request Inactive/All directly. | Admins see the requested statuses plus status/stamp; Users see active records only and receive 403 for inactive/all. | **Partial pass — mocked API test** covers inactive Admin data and User inactive denial. All-filter and browser behavior not run. |
| DPT-CREATE-01 | Submit Department code `D-001` (5 characters) and a valid name as an authorized User/Admin. | A valid ID up to 5 characters is accepted once. | **Pass — mocked route test after this branch's fix.** The API accepts `D-001`; six-character codes are rejected. The UI limit is 5. Live database/browser verification remains unrun. |
| DPT-CREATE-02 | Try blank/whitespace name, a 20-character name, then a 21-character name. | Blank is rejected; 20 characters is accepted; 21 is rejected with clear feedback. | Not run against a live database/browser. |
| DPT-CREATE-03 | Create using an existing Department ID. | Duplicate is rejected; existing row remains unchanged; no duplicate is created. | Not run against a live database. |
| DPT-EDIT-01 | Edit the name; attempt to change the ID in the UI and by direct API request. | Name is updated; ID remains immutable; stamp records actor/action/time. | Not run against a live database/browser. |
| DPT-DELETE-01 | Deactivate a Department with no active Job History, then restore it as Admin/Superadmin. | Deactivation is soft; status and stamp update; restore returns it to Active and updates stamp. | Not run through `manage_department` against a live database. CI confirms trigger/schema presence only. |
| DPT-DELETE-02 | Deactivate a Department with active Job History, then inspect history and retry after history is inactive. | Active history blocks deactivation; inactive history is preserved; no history is physically deleted or altered. | **Partial pass — CI FK/parent-status verification** confirms inactive history survives parent status changes and physical deletes are restricted. `manage_department` runtime behavior not run. |
| DPT-AUTH-01 | Send direct Add/Edit/Delete requests with no right and with each single right. | Only the matching existing right authorizes its operation; denied requests do not call the mutation RPC. | **Pass — mocked route test.** The complete right matrix now runs with a valid 5-character code; denied requests do not call the RPC. |
| DPT-AUTH-02 | Request Department data without module access; try restore as User with `DEPARTMENT_DELETE`. | No module access is denied; module-only access is read-only; User restore is denied. | **Pass — mocked route tests** cover module access/read-only separation and deny User restore. |

### Job

| ID | Scenario and steps | Expected result | Result |
| --- | --- | --- | --- |
| JOB-LIST-01 | Load Jobs; search by ID and title; filter Active/Inactive/All. | Matching rows and filters are correct; Users see active rows only; Admins/Superadmins can inspect inactive status/stamp. | Not run in a browser/live database. |
| JOB-CREATE-01 | Create a unique Job with a 5-character ID and 20-character title; also try 6-character ID and 21-character title. | Maximum lengths are accepted; over-limit values are rejected. | **Partial pass — unit/static tests** cover overlong ID rejection and the UI's 5/20 limits. Exact boundaries not exercised against the database. |
| JOB-CREATE-02 | Submit a valid ID with a blank/whitespace title through the UI and direct POST/PUT. | Required title is rejected; no RPC or row is created. | **Pass — mocked API tests after this branch's fix.** POST and PUT reject blank titles before the RPC; the UI marks the title required. Migration 052 adds database-level rejection and passed PR CI verification. |
| JOB-CREATE-03 | Create using an existing Job ID. | Duplicate is rejected; existing Job remains unchanged. | Not run against a live database. |
| JOB-EDIT-01 | Edit the title; attempt to change the Job ID in the UI and by direct API request. | Title is updated; ID remains immutable; stamp records actor/action/time. | Not run against a live database/browser. |
| JOB-DELETE-01 | Soft-delete a Job with no active Job History, then restore it as Admin/Superadmin. | Status and stamp update; the row is hidden from active results and reappears after restore. | Not run through `manage_job` against a live database. CI confirms trigger/schema presence only. |
| JOB-DELETE-02 | Attempt to delete a Job referenced by active Job History, then inspect history after deactivation/restore. | Active history blocks deletion; existing history is preserved; no physical delete occurs. | **Partial pass — CI FK/parent-status verification** confirms history preservation and physical-delete restriction. `manage_job` runtime behavior not run. |
| JOB-AUTH-01 | Send direct Add/Edit/Delete requests with no right and with each single right; try restore as User with `JOB_DELETE`. | Only the matching right authorizes each operation; User restore is denied; Admin/Superadmin restore is allowed. | **Partial pass — unit tests** confirm an authenticated Add RPC call and deny User restore. Full direct-request matrix not run. |

## Execution evidence

| Command or run | Result |
| --- | --- |
| `node --test lib/job-crud.test.mjs` (before aligning the title expectation) | 4 passed. It also exposed a stale test reference to migration `038_job_crud_rpc.sql`; the migration is `039_job_crud_rpc.sql`. The reference was corrected in this branch. |
| `node --test lib/authorization-routes.test.mjs lib/job-crud.test.mjs lib/login-form.test.mjs` in `web/` after the PR fixes | **152 passed, 0 failed.** Covers the Department authorization matrix and over-limit code case, Job POST/PUT title validation, migration reference, and login navigation timing. |
| `npm.cmd test` in `web/` after the PR fixes | **517 passed, 1 failed (518 total).** The remaining failure is the existing Job History administrator-rights expectation in `lib/dashboard-policy.test.mjs`; that policy/test is unchanged by this PR. |
| `npm.cmd run build` in `web/` after the PR fixes | **Pass.** Production build and TypeScript validation completed. |
| [HOPE migrations CI run #48067215952](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48067215952) | Pass on `main` commit `b318d1d`. Department/Job schema and trigger checks, and related-record delete checks, passed. These checks do not execute the full browser CRUD matrix or verify each RPC's stamp values. |
| [Web smoke CI run #48067216266](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48067216266) | Pass (4 generic smoke tests). It does not cover Department/Job CRUD. |
| [PR smoke CI run #48374949591](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48374949591) | **Pass** on commit `98a4a95` (4 generic smoke tests). It does not cover Department/Job CRUD. |
| PostgreSQL migration/trigger verification for migration 052 | **Pass — [HOPE migrations CI run #48374949467](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48374949467)** on commit `98a4a95`. This CI job applies the migration and runs the database-level blank-title verification. |
| Browser CRUD with authorized/unauthorized accounts and a live database | Not run. The isolated worktree has no configured test environment; the root worktree's ignored environment was not reused because its target database and account credentials were not confirmed as safe for mutation testing. |

## Mismatches fixed in this branch

1. Department code was limited to 3 characters in the UI and API despite issue #146 allowing 5. This branch updates the form, collection API, and item API to accept up to 5 characters.
2. Job title was optional in the form/API and database RPC path despite issue #147 requiring it. This branch requires a title in the UI and POST/PUT handlers and adds migration 052 to reject blank database inserts/title updates without rewriting existing nullable rows.
3. This test plan did not locate an applicable Hope ERP Student Guide. Confirm the list/read and restore mapping with the product owner before claiming guide-specific verification.

## Result and exit criteria

Department/Job requirements are **not fully verified**. The implementation mismatches are fixed on this branch, focused tests pass, and migration 052 passed CI. The full web suite still has one unrelated existing policy-test failure; live browser/database CRUD, audit/stamp behavior, and guide-specific policy confirmation remain outstanding. Keep #173 open until those exit criteria are met and the final results are reviewed.
