# S3-TST-04: Salary Visibility and HR Per-Right Permission Tests
 
| Field | Value |
| --- | --- |
| Issue | #176 |
| Sprint | 3 |
| Role | Tester |
| Document status | Test cases ready. **Execution pending** (see Results Log) |
| Suggested path in repo | `docs/testing/S3/S3-TST-04-Salary-Visibility-and-HR-Per-Right-Permission-Tests.md` |
 
## 1. Objective
 
Verify that salary and job-history data is protected, and that HR actions follow the approved per-right authorization policy. Every protection is checked at two levels:
 
- **UI:** the data or control is hidden or disabled.
- **Server:** a direct page request or API call is refused. A hidden button alone is not a pass.
 
## 2. Traceability to Acceptance Criteria
 
| # | Acceptance criterion | Test cases |
| --- | --- | --- |
| AC1 | No `JOBHISTORY_VIEW` means no salary or job-history details in the UI or via direct page/API requests | TC-SAL-01 to TC-SAL-09 |
| AC2 | Authorized users reach only the HR data and actions their rights allow | TC-RGT-01 to TC-RGT-13, TC-SAL-10 |
| AC3 | Every existing HR action right is tested | TC-RGT-01 to TC-RGT-13 |
| AC4 | Superadmin implicit rights; explicit grants for Admins and Users (Task 7 policy) | TC-ROLE-01 to TC-ROLE-10 |
| AC5 | Pending, Rejected, Inactive, Blocked accounts are denied | TC-ACCT-01 to TC-ACCT-08 |
| AC6 | Users see active records only; inactive records and status/stamp info only for roles allowed by the Student Guide | TC-REC-01 to TC-REC-07 |
| AC7 | View/restore permission mapping tested; unresolved mappings logged as blockers | TC-MAP-01 to TC-MAP-04, Section 9 |
| AC8 | Results and evidence recorded; defects logged as linked issues | Sections 10 and 11 |
 
## 3. Rights Under Test
 
| Resource | Rights |
| --- | --- |
| Employee | `EMPLOYEE_ADD`, `EMPLOYEE_EDIT`, `EMPLOYEE_DELETE` |
| Job history | `JOBHISTORY_VIEW`, `JOBHISTORY_ADD`, `JOBHISTORY_EDIT`, `JOBHISTORY_DELETE` |
| Department | `DEPARTMENT_ADD`, `DEPARTMENT_EDIT`, `DEPARTMENT_DELETE` |
| Job | `JOB_ADD`, `JOB_EDIT`, `JOB_DELETE` |
 
No other rights are assumed. If a behavior needs a right that is not on this list (for example, a restore action), it is recorded as a blocker (Section 9), not tested against a guessed right.
 
## 4. Preconditions and Test Accounts
 
All accounts used below are **Approved, Active, unblocked** unless the row says otherwise. Create them in the DEV environment only. Do not test against Main.
 
| Account | Role | Rights granted | Purpose |
| --- | --- | --- | --- |
| SA-1 | Superadmin | none explicit (implicit only) | Implicit rights |
| SA-2 | Superadmin | Blocked, or Inactive, or not Approved (one variant each) | Ineligible Superadmin |
| AD-0 | Admin | none | Baseline denial |
| AD-ALL | Admin | all 13 rights | Full explicit grant |
| AD-ONE-x | Admin | exactly one right `x` (one account per right, or revoke and re-grant between runs) | Per-right isolation |
| US-0 | User | none | Baseline denial |
| US-ALL | User | all 13 rights | Full explicit grant for a User |
| US-ONE-x | User | exactly one right `x` | Per-right isolation |
| ST-PEND | any | Approval = Pending | Account status |
| ST-REJ | any | Approval = Rejected | Account status |
| ST-INACT | any | Status = Inactive | Account status |
| ST-BLOCK | any | `is_blocked` = true | Account status |
| ST-UNLINK | none | Auth user with no linked profile | Account status |
 
**Test data needed:** at least one active and one inactive record each for Employee, Job History, Department and Job. At least one Job History record must have a salary value.
 
**Endpoints:** fill the table below from the implementation before execution. Direct-request tests use these.
 
| Resource | Page route | API route(s) | Methods |
| --- | --- | --- | --- |
| Employee | _fill in_ | _fill in_ | _fill in_ |
| Job history | _fill in_ | _fill in_ | _fill in_ |
| Department | _fill in_ | _fill in_ | _fill in_ |
| Job | _fill in_ | _fill in_ | _fill in_ |
 
**Tools:** browser with dev tools, plus an API client (curl, Postman or similar) using each account's session cookie.
 
## 5. Salary and Job-History Protection (AC1, AC2)
 
Account for TC-SAL-01 to 09: **AD-0** and **US-0** (no `JOBHISTORY_VIEW`), plus **AD-ONE-x / US-ONE-x** where `x` is any right other than `JOBHISTORY_VIEW`.
 
| ID | Test | Expected |
| --- | --- | --- |
| TC-SAL-01 | Open the employee detail page; look for a job-history section or tab | Not shown; no salary values anywhere |
| TC-SAL-02 | Open the employee list; check columns, row details, hover cards and exports | No salary or job-history fields |
| TC-SAL-03 | Request the job-history page URL directly | Denied (redirect, 403 or 404 per app convention); no data in the response body |
| TC-SAL-04 | Call the job-history API (list and by-ID) directly | 401/403 (or app-standard denial); response contains no salary or job-history fields |
| TC-SAL-05 | Call the employee API (list and by-ID) and inspect the JSON | No salary or job-history fields embedded in employee payloads |
| TC-SAL-06 | Use search, filter and sort on employees with salary-related terms | No results or ordering that reveals salary |
| TC-SAL-07 | Inspect page source, network responses and client state (dev tools) | No salary data delivered to the browser and merely hidden with CSS/JS |
| TC-SAL-08 | Guess or iterate IDs for job-history records | Same denial for every ID; no difference between existing and non-existing IDs that leaks existence |
| TC-SAL-09 | Repeat TC-SAL-03/04 unauthenticated (no session) | Redirect to login or 401; no data |
| TC-SAL-10 | With **only** `JOBHISTORY_VIEW` (AD-ONE-JOBHISTORY_VIEW, US-ONE-JOBHISTORY_VIEW): view job history, then attempt add, edit, delete via UI and API | View works; add, edit and delete are denied at UI and API |
 
## 6. Per-Right Action Tests (AC2, AC3)
 
Run each test case with a **granted** account (one explicit right, nothing else) and a **not granted** account (all other rights, but not this one). That isolates the right under test.
 
For every row, check three things:
 
- **(a) Granted:** the action works through the UI **and** the API.
- **(b) Not granted, UI:** the control is hidden or disabled.
- **(c) Not granted, direct request:** calling the API or page directly is refused, and no data changes.
 
| ID | Right | Action tested |
| --- | --- | --- |
| TC-RGT-01 | `EMPLOYEE_ADD` | Create an employee |
| TC-RGT-02 | `EMPLOYEE_EDIT` | Edit an employee |
| TC-RGT-03 | `EMPLOYEE_DELETE` | Delete an employee |
| TC-RGT-04 | `JOBHISTORY_VIEW` | View job history and salary |
| TC-RGT-05 | `JOBHISTORY_ADD` | Add a job-history record |
| TC-RGT-06 | `JOBHISTORY_EDIT` | Edit a job-history record |
| TC-RGT-07 | `JOBHISTORY_DELETE` | Delete a job-history record |
| TC-RGT-08 | `DEPARTMENT_ADD` | Create a department |
| TC-RGT-09 | `DEPARTMENT_EDIT` | Edit a department |
| TC-RGT-10 | `DEPARTMENT_DELETE` | Delete a department |
| TC-RGT-11 | `JOB_ADD` | Create a job |
| TC-RGT-12 | `JOB_EDIT` | Edit a job |
| TC-RGT-13 | `JOB_DELETE` | Delete a job |
 
**Expected result for every row:** (a) succeeds; (b) control not available; (c) refused with an app-standard denial and the database record is unchanged (verify by re-reading the record).
 
**Extra checks:**
 
- After a right is revoked, the action is denied on the **next request** without needing a fresh login. If the app only applies changes at next login, record that as observed behavior and confirm it matches the policy.
- A right on one resource does not leak access to another (for example, `JOB_EDIT` does not allow editing a department).
- Whether `JOBHISTORY_ADD/EDIT/DELETE` require `JOBHISTORY_VIEW` is **not assumed**. Test both combinations and compare with the policy (Section 9, B-04).
 
## 7. Role and Eligibility Tests (AC4)
 
| ID | Test | Expected |
| --- | --- | --- |
| TC-ROLE-01 | SA-1 (no explicit grants) performs every action in Section 6 | All allowed (implicit rights) |
| TC-ROLE-02 | SA-1 views salary and job history | Allowed |
| TC-ROLE-03 | SA-2 variants (Blocked, Inactive, not Approved) attempt the same actions | All denied; implicit rights apply only to **eligible** Superadmins (approved, active, unblocked) |
| TC-ROLE-04 | AD-0 attempts every action in Section 6 | All denied (Admins get no implicit HR rights) |
| TC-ROLE-05 | AD-ALL performs every action | All allowed |
| TC-ROLE-06 | AD-ONE-x for each right | Only action `x` allowed (covered by Section 6) |
| TC-ROLE-07 | US-0 attempts every action | All denied |
| TC-ROLE-08 | US-ALL performs every action | All allowed, within any role limits in the policy |
| TC-ROLE-09 | Grant a right to an Admin or User, then revoke it | Access granted, then removed |
| TC-ROLE-10 | Demote or promote a user between User and Admin | Rights follow the policy; no stale access after the change |
 
If the approved Task 7 policy says an Admin or User cannot hold a particular right at all, TC-ROLE-05/08 are adjusted to that policy and the difference is noted in the Results Log.
 
## 8. Account Status, Record Visibility and View/Restore (AC5, AC6, AC7)
 
### 8.1 Account status (AC5)
 
| ID | Test | Expected |
| --- | --- | --- |
| TC-ACCT-01 | ST-PEND logs in | Denied; no dashboard or HR data |
| TC-ACCT-02 | ST-REJ logs in | Denied |
| TC-ACCT-03 | ST-INACT logs in | Denied |
| TC-ACCT-04 | ST-BLOCK logs in | Denied |
| TC-ACCT-05 | ST-UNLINK logs in | Denied |
| TC-ACCT-06 | Each of the above requests HR pages and APIs directly (valid session if one can be obtained, otherwise no session) | Denied; no HR data |
| TC-ACCT-07 | A signed-in user with rights is blocked (or set Inactive) mid-session, then requests an HR page or API | Denied on the next request |
| TC-ACCT-08 | Approval status entered in a different letter case (for example `approved` versus `Approved`) | Behaves the same; matches the documented case-insensitive comparison |
 
### 8.2 Record visibility (AC6)
 
Roles that may see inactive records and status/stamp information come from the **Student Guide**. Fill the role list in the Results Log before running.
 
| ID | Test | Expected |
| --- | --- | --- |
| TC-REC-01 | User opens lists for employees, jobs, departments and job history | Active records only |
| TC-REC-02 | User opens an inactive record by direct URL or ID | Denied or not found; no data |
| TC-REC-03 | User calls the API with filters such as `status=inactive` or `include_inactive=true` | Filter ignored or denied; no inactive records returned |
| TC-REC-04 | User views a record; look for status, created/updated stamps, and modified-by | Not shown (unless the Student Guide allows it for Users) |
| TC-REC-05 | A role the Student Guide allows views inactive records | Inactive records shown, clearly marked |
| TC-REC-06 | The same allowed role views status/stamp information | Shown |
| TC-REC-07 | A role the Student Guide does not allow repeats TC-REC-03/04 | Denied, same as a User |
 
### 8.3 View/restore mapping (AC7)
 
| ID | Test | Expected |
| --- | --- | --- |
| TC-MAP-01 | List each view and restore action present in the implementation | Each maps to an approved right |
| TC-MAP-02 | For each mapped action, run granted and not-granted checks (as in Section 6) | Allowed only with the mapped right |
| TC-MAP-03 | For any action with no approved mapping | **Do not test against a guessed right.** Log as a blocker (Section 9) |
| TC-MAP-04 | Attempt restore through the API without the mapped right | Denied; record stays inactive |
 
## 9. Blockers and Open Questions
 
Record items here instead of assuming rights or rules. Update the status as answers arrive.
 
| ID | Question | Needed from | Affects | Status |
| --- | --- | --- | --- | --- |
| B-01 | Which right (if any) allows viewing inactive records and restoring records? Is there an approved mapping for each resource? | Task 7 policy / Scrum Master | TC-MAP-01 to 04, TC-REC | Open |
| B-02 | Which roles may see inactive records and status/stamp info (Student Guide)? | Student Guide | TC-REC-04 to 07 | Open |
| B-03 | Link to the approved Task 7 policy (version and location) | Scrum Master | TC-ROLE | Open |
| B-04 | Do `JOBHISTORY_ADD/EDIT/DELETE` require `JOBHISTORY_VIEW`? | Task 7 policy | TC-RGT-05 to 07 | Open |
| B-05 | Can Users hold every right, or are some rights Admin-only? | Task 7 policy | TC-ROLE-08 | Open |
| B-06 | Endpoint list and methods for each HR resource (Section 4) | Developer | All direct-request tests | Open |
| B-07 | Is the implementation (PR #256 and related) merged and deployed to DEV? | Developer / DB Admin | Execution of all tests | Open |
 
## 10. Results Log
 
Fill in during execution. Status values: Not run, Pass, Fail, Blocked.
 
| Test group | Tester | Date | Environment | Status | Evidence (link or screenshot) | Defect issue |
| --- | --- | --- | --- | --- | --- | --- |
| TC-SAL-01 to 10 | | | DEV | Not run | | |
| TC-RGT-01 to 13 | | | DEV | Not run | | |
| TC-ROLE-01 to 10 | | | DEV | Not run | | |
| TC-ACCT-01 to 08 | | | DEV | Not run | | |
| TC-REC-01 to 07 | | | DEV | Not run | | |
| TC-MAP-01 to 04 | | | DEV | Not run | | |
 
Evidence for each failed or blocked case should include: account used, request or page, expected versus actual result, and a screenshot or response capture. Remove real salary values and tokens from screenshots before committing.
 
## 11. Defect Logging
 
For each failure, open an issue titled `[BUG] <short description> (S3-TST-04, <TC-ID>)` and include:
 
- Steps to reproduce, account and rights used
- Expected and actual result
- Severity: **Critical** for any salary/job-history exposure or server-side bypass; High for a wrong allow or deny on an HR action; Medium or Low for UI-only mismatches
- Link back to #176
 
Add the defect link to the Results Log row.
 
## 12. Definition of Done and PR
 
- [ ] Test cases and results are committed or linked in a single-responsibility PR with `Closes #176`
- [ ] The PR is peer-reviewed and merged into `main`
 
Suggested branch: `feature/S3-TST-04-salary_visibility_hr_permission_tests`
 
Suggested PR title: `test(S3-TST-04): add salary visibility and HR per-right permission tests`
 
Suggested PR description:
 
```markdown
