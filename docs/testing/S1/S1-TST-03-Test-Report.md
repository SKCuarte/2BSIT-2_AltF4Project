# S1-TST-03: User Management Test Report

## Result summary

**Automated unit tests: 78 passed, 0 failed.** The test command was run against this PR's head commit. These tests use mocks; they are not browser, live API, or database test results. No live user-management workflow or PostgreSQL verification was executed.

The report distinguishes implemented and unit-tested behavior from implementation present but not exercised end to end, and from behavior not provided by the User Management UI/API. In particular, approval decisions and User/Admin role changes are implemented. The database verification script contains last-Superadmin guard assertions, but was not run.

## Tested build and environment

| Item | Recorded value |
| --- | --- |
| Repository | `SKCuarte/2BSIT-2_AltF4Project` |
| Pull request | `#116` |
| Branch tested | PR head (`S1-TST-03]-Test-cases-User-Management-(add,-edit,-block/unblock,-approve,-designate-admin)-#34`) |
| Commit tested | `e5677a1fcf9ada8c2e44c6b18cdc61bcb8f8ac15` |
| Execution date | 2026-12-01 |
| OS / runtime | Windows; Node.js `v24.22.1` |
| Automated command | From `web/`: `npm.cmd test` |
| Automated result | **78 passed, 0 failed** (`node --test lib/*.test.mjs`) |
| Browser / URL | No browser test run. The `dev` script uses Next.js's default `http://localhost:3000`; neither port 3000 nor 3001 was tested. |
| Database | No PostgreSQL execution; `psql` was unavailable. |
| Test identities | Unit tests use mocks. No real accounts or credentials were used. |
| Screenshots / logs | No browser screenshots, live API logs, or database output were captured. The automated test output is the recorded evidence below. |

## Reproduction and evidence

From the repository root:

```powershell
Set-Location web
npm.cmd test
```

Result at commit `e5677a1fcf9ada8c2e44c6b18cdc61bcb8f8ac15`: `tests 78`, `pass 78`, `fail 0`, `cancelled 0`, `skipped 0`.

The 78 passing tests include mocked coverage for user provisioning, name/block-change validation, approval decisions, promotion/demotion eligibility, and Admin/Superadmin visibility. They establish behavior of the tested helpers, not successful interaction with the UI, API, or database.

### Focused retest — 2026-12-04

At PR commit `2ded34747abb6a7ee9e9b4c60d769d6162e017bd`, which includes the unblock test, run from `web/`:

```powershell
node --test lib/user-management.test.mjs lib/admin-provisioning.test.mjs
```

Result: **33 passed, 0 failed**. This focused mocked-unit result is not a browser, live API, or database result.

Relevant implementation and verification files:

- [User Management UI](../../../web/components/user-management.tsx)
- [Superadmin approval panel](../../../web/components/superadmin-approval-panel.tsx)
- [Approval decision API](../../../web/app/api/admin/approvals/[id]/route.ts)
- [User update API](../../../web/app/api/admin/users/[id]/route.ts)
- [User Management unit tests](../../../web/lib/user-management.test.mjs)
- [Admin provisioning unit tests](../../../web/lib/admin-provisioning.test.mjs)
- [Database verification SQL](../../../db/verification/user_management_verification.sql)

The verification SQL is referenced as source evidence only; it was **not executed**. Its last-active-Superadmin guard block checks demote, block, and delete attempts (among other guard cases) for rejection with `restrict_violation`. These are SQL assertions, not observed database results. The script does not verify the wording of a user-facing error message.

## Test cases

`ADM-01`, `SA-01`, and `USR-01` denote synthetic Admin, Superadmin, and User test identities. Unit tests use mocks rather than signing in with these accounts. “Not run” means the UI/API/database procedure was not executed.

| ID / scenario | Preconditions and roles | Reproducible steps | Expected result | Actual result and status |
| --- | --- | --- | --- | --- |
| UM-ADD-01 — Admin adds a User | Approved, active, unblocked `ADM-01`; unique test email. | Sign in as `ADM-01`; open User Management → Add User; submit valid names and email; inspect the created profile. | A single User is created as Pending and requires first-login password setup. | **Unit pass:** mocked provisioning tests cover creating a Pending User and first-login password setup. No UI/API request or database row was created. |
| UM-EDIT-01 — Edit first and last name | `ADM-01`; eligible `USR-01`. | Open Edit for `USR-01`; change both names and save; verify after refresh. Confirm email and role are not editable in this dialog. | First and last name persist; email and role remain unchanged. | **Unit pass (validation only):** tests cover bounded name changes and reject other edit payloads. UI/API persistence was not run. The UI explicitly says email and role cannot be changed here. |
| UM-BLOCK-01 — Block a User | `ADM-01`; active, unblocked `USR-01`. | Select Block; confirm; then inspect status and sign-in behavior. | Account becomes blocked; permission rows are preserved; sign-in follows the blocked-account policy. | **Unit pass (update only):** mocked tests cover an authorized block update. Sign-in behavior and persisted permission rows were not checked. |
| UM-UNBLOCK-01 — Unblock a User | `ADM-01`; blocked `USR-01`. | Select Unblock; confirm; refresh and inspect status and permissions. | Account becomes unblocked and prior permissions remain. | **Unit pass (mocked helper):** the focused retest verifies an authorized unblock writes `is_blocked: false`. UI/API persistence and permission retention were not checked. |
| UM-APPROVE-01 — Pending to Approved | `SA-01`; target User is Pending. | Open the approval panel; approve the target; inspect status and access after refresh/sign-in. | Status becomes Approved and account status/access follows the approval policy. | **Unit pass (mocked helper):** approval tests cover a Pending User becoming Approved and Active. The approval UI/API was not exercised. |
| UM-REJECT-01 — Pending to Rejected | `SA-01`; target User is Pending. | Open the approval panel; reject the target; inspect status and access after refresh/sign-in. | Status becomes Rejected and the account does not become Active. | **Unit pass (mocked helper):** rejection tests cover a Pending User remaining inactive. The approval UI/API was not exercised. |
| UM-ROLE-PROMOTE-01 — Promote User to Admin | `SA-01`; target is an approved, active, unblocked User. | Use Promote to Admin; confirm; verify persisted role and authorization. | Superadmin promotion changes the role to Admin. | **Unit pass (mocked helper):** eligible promotion is covered. No live role change was executed. |
| UM-ROLE-DEMOTE-01 — Demote Admin to User | `SA-01`; target is an approved, active, unblocked Admin. | Use Demote to User; confirm; verify persisted role and authorization. | Superadmin demotion changes the role to User. | **Unit pass (mocked helper):** eligible demotion is covered. No live role change was executed. |
| UM-ROLE-RESTRICT-01 — Admin attempts promotion | `ADM-01`; target is an eligible User. | Attempt to promote the target through the management action/API. | Admin cannot promote a User to Admin. | **Unit pass (mocked helper):** Admin promotion is denied. No live request was made. |
| UM-ROLE-ELIGIBILITY-01 — Promote/demote inactive or blocked accounts | `SA-01`; targets include Pending, blocked, and inactive User/Admin accounts. | Attempt promotion or demotion for each target status; inspect role and response. | Ineligible accounts are not promoted or demoted. | **Partial unit evidence:** tests cover Pending/blocked promotion denial. No inactive-account role-change case was run; UI role controls are limited to Active accounts. |
| UM-VIS-ADMIN-01 — Admin visibility restrictions | `ADM-01`; User, Admin, and Superadmin records. | Load/search/filter the user list as Admin; attempt restricted account access/update. | Admin can manage User accounts only; Admin and Superadmin records are excluded and protected. | **Unit pass (mocked):** list scoping and update restrictions are covered. No live endpoint was called. |
| UM-VIS-SA-01 — Superadmin visibility restrictions | `SA-01`; User, Admin, and Superadmin records. | Load/search/filter the user list as Superadmin; attempt to access a Superadmin target. | Superadmin can manage User and Admin accounts, but not Superadmin accounts. | **Unit pass (mocked):** list scoping and Superadmin-target restrictions are covered. No live endpoint was called. |

## Guardrail 2 — last-Superadmin protection

For each attempted action, the expected result is rejection with the last active Superadmin unchanged. The SQL assertions below are present in `../db/verification/user_management_verification.sql`; they were **not executed** in this test run.

| ID / attempted action | Preconditions and roles | Reproducible steps | Expected result | Actual result and status |
| --- | --- | --- | --- | --- |
| UM-G2-01 — Demote the last Superadmin | Disposable database; exactly one active `SA-01`. | Attempt to change the account role to Admin. | Rejected; role remains Superadmin. | **SQL assertion present, not run:** expected `restrict_violation`. |
| UM-G2-02 — Block the last Superadmin | Disposable database; exactly one active `SA-01`. | Attempt to set `is_blocked = TRUE`. | Rejected; account remains unblocked. | **SQL assertion present, not run:** expected `restrict_violation`. |
| UM-G2-03 — Inactivate the last Superadmin | Disposable database; exactly one active `SA-01`. | Attempt to set account status to Inactive. | Rejected; account remains active. | **SQL assertion present, not run:** expected `restrict_violation`. |
| UM-G2-04 — Reject the last Superadmin | Disposable database; exactly one active `SA-01`. | Attempt to set approval status to Rejected. | Rejected; approval status remains unchanged. | **SQL assertion present, not run:** expected `restrict_violation`. |
| UM-G2-05 — Delete the last Superadmin | Disposable database; exactly one active `SA-01`. | Attempt to delete the account. | Rejected; account remains. | **SQL assertion present, not run:** expected `restrict_violation`. |
| UM-G2-06 — Deactivate the Superadmin role | Disposable database; active Superadmin role and one active `SA-01`. | Attempt to set the Superadmin role catalogue status to Inactive. | Rejected; role remains active. | **SQL assertion present, not run:** expected `restrict_violation`. |
| UM-G2-07 — Verify a clear error | Execute each applicable action and capture response. | Record the UI/API message or database error for every rejected attempt and verify state remains unchanged. | Each attempt is rejected with a clear, actionable error. | **Not verified:** the SQL script checks the exception class, not message wording; no database or live UI/API response was captured. |

## Conclusion and follow-up

The 78 passing unit tests were run at the PR head commit recorded above. They provide mocked evidence for the cases identified as unit passes. They do not establish that the full UI, live API, or database passed. The approval panel/API, User/Admin promote/demote actions, and last-Superadmin SQL assertions are implemented/present, but the live workflows and SQL procedure remain unrun. The report makes no claim that all requested scenarios passed.

For full end-to-end evidence, run the UI/API cases against an agreed test deployment and run the verification SQL against a disposable configured database. Record sanitized output and the tested commit for each run. Do not use production accounts or credentials.
