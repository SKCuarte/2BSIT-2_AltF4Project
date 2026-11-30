# S1-TST-04: Permission Matrix and Server Enforcement

## Result summary

**Automated unit tests: Pass (78/78). Browser, HTTP integration, and database matrix: Not run.**

The original report claimed that a standard User could see User Management and that `GET /api/admin/users` returned 200. It did not include a tested commit, screenshots, request/response logs, or account states. At the PR base commit, the dashboard conditionally hides the User Management link, `/dashboard/users` redirects users without approved Admin/Superadmin access, and the API returns 403 to a signed-in account without that access. The earlier bug claims are therefore removed as unsupported and contradicted by the checked source; the runtime behavior has **not** been reverified.

The database contains 36 seeded rights across five modules. The matrix below specifies the expected effective-rights result for every right. It is not evidence that the corresponding business screens or API actions work: this branch has no Customer, Product, HR, Sales, or Reports screens/endpoints, and rights changes cannot currently be saved because policy approval is pending.

## Tested revision and environment

| Item | Recorded value |
| --- | --- |
| Repository | `SKCuarte/2BSIT-2_AltF4Project` |
| PR branch | `S1-TST-04]-Permission-matrix-tests-(superadmin/admin/user-x-each-right)-using-test-accounts-#35` |
| Commit tested | `0986e1d6b59e4e44fee94ba485b4ccd6289115ec` |
| Base revision | `main` at `1b561e06287209b039cb62d4489c8a6d605e4669` |
| Execution date | 2026-12-01 |
| Runtime | Windows; Node.js `v24.22.1` |
| Automated command | From `web/`: `npm test` |
| Automated result | **78 passed, 0 failed** (`node --test lib/*.test.mjs`) |
| Browser / URL | No browser test run. `web/package.json` starts Next.js with `next dev` and no port override; the default is `http://localhost:3000`. Port 3000 was not tested. |
| Database | PostgreSQL verification was not run; `psql` is unavailable in this environment. |
| Screenshots / HTTP transcripts | None are present. No live response status or response body is claimed below. |

## Test identities and setup

Use an isolated development/test Supabase project only. The labels below are fixture names, not real email addresses or credentials.

| Fixture label | Role and required state | Purpose |
| --- | --- | --- |
| `SA-01` | Superadmin; Approved, Active, unblocked | Implicit-rights and Superadmin-only endpoint checks |
| `ADM-01` | Admin; Approved, Active, unblocked | Admin endpoint and explicit-rights checks |
| `USR-01` | User; Approved, Active, unblocked | Unauthorized management/API checks and explicit-rights checks |
| `PENDING-01` | User; Pending, Active, unblocked | Approval endpoint checks |

1. Provision `SA-01` and `ADM-01` through the team's approved test-only administrator/fixture process. Never promote accounts directly in production.
2. Register `USR-01` and `PENDING-01` through the test registration flow. A new User starts Pending. As `SA-01`, list pending registrations at `/api/admin/approvals` and approve `USR-01` through the approval panel or `PATCH /api/admin/approvals/{id}` with `{"action":"approve"}`. Leave `PENDING-01` pending for rejection/approval tests.
3. Complete the approved User's password setup, then sign in separately as each fixture in the browser to obtain its own same-origin session cookie. Do not copy session cookies, tokens, service-role keys, or passwords into this report.
4. For matrix cases, prepare active/inactive `user_permission` assignments for `ADM-01` and `USR-01` only in the disposable test database. `SA-01` must have no explicit permission rows.
5. Before each API request, record the fixture's role, `approval_status`, account `status`, `is_blocked`, and whether the session is valid. Reset test data between cases.

## Expected effective-rights matrix

The source of the catalogue and policy is [migration 003](db/migrations/003_user_management.sql): Superadmin receives every active catalogue right implicitly. Admin and User rights are controlled by an active `user_permission` row; neither role receives all rights merely from its role name. Approval and account state are separate access gates. In the table, **Implicit grant** means `granted = true` for an active right and eligible Superadmin. **Assignment-controlled** means `granted = true` only when that account has an active assignment; missing or Inactive assignment means `false`.

The `UI/API surface` column is intentionally explicit: these seeded rights have no matching module-specific business screen or action API in this branch. Their effective-rights values can be checked in the database view; module button visibility and business API enforcement cannot be executed until those features exist.

| Module | Right code | Seeded action label | `SA-01` expected | `ADM-01` expected | `USR-01` expected | UI/API surface and execution |
| --- | --- | --- | --- | --- | --- | --- |
| Customer | `CUSTOMER_ADD` | Add Customer | Implicit grant | Assignment-controlled | Assignment-controlled | No Customer screen/API; matrix execution not run |
| Customer | `CUSTOMER_EDIT` | Edit Customer | Implicit grant | Assignment-controlled | Assignment-controlled | No Customer screen/API; matrix execution not run |
| Customer | `CUSTOMER_DELETE` | Delete Customer | Implicit grant | Assignment-controlled | Assignment-controlled | No Customer screen/API; matrix execution not run |
| Product | `PRODUCT_ADD` | Add Product | Implicit grant | Assignment-controlled | Assignment-controlled | No Product screen/API; matrix execution not run |
| Product | `PRODUCT_EDIT` | Edit Product | Implicit grant | Assignment-controlled | Assignment-controlled | No Product screen/API; matrix execution not run |
| Product | `PRODUCT_DELETE` | Delete Product | Implicit grant | Assignment-controlled | Assignment-controlled | No Product screen/API; matrix execution not run |
| Product | `PRICE_ADD` | Add Price | Implicit grant | Assignment-controlled | Assignment-controlled | No Product screen/API; matrix execution not run |
| Product | `PRICE_EDIT` | Edit Price | Implicit grant | Assignment-controlled | Assignment-controlled | No Product screen/API; matrix execution not run |
| Product | `PRICE_DELETE` | Delete Price | Implicit grant | Assignment-controlled | Assignment-controlled | No Product screen/API; matrix execution not run |
| Human Resources | `JOB_ADD` | Add Job | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `JOB_EDIT` | Edit Job | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `JOB_DELETE` | Delete Job | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `DEPARTMENT_ADD` | Add Department | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `DEPARTMENT_EDIT` | Edit Department | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `DEPARTMENT_DELETE` | Delete Department | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `EMPLOYEE_ADD` | Add Employee | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `EMPLOYEE_EDIT` | Edit Employee | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `EMPLOYEE_DELETE` | Delete Employee | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `JOBHISTORY_VIEW` | View Job History | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `JOBHISTORY_ADD` | Add Job History | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `JOBHISTORY_EDIT` | Edit Job History | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Human Resources | `JOBHISTORY_DELETE` | Delete Job History | Implicit grant | Assignment-controlled | Assignment-controlled | No HR screen/API; matrix execution not run |
| Sales | `SALES_ADD` | Add Sale | Implicit grant | Assignment-controlled | Assignment-controlled | No Sales screen/API; matrix execution not run |
| Sales | `SALES_EDIT` | Edit Sale | Implicit grant | Assignment-controlled | Assignment-controlled | No Sales screen/API; matrix execution not run |
| Sales | `SALES_DELETE` | Delete Sale | Implicit grant | Assignment-controlled | Assignment-controlled | No Sales screen/API; matrix execution not run |
| Sales | `SALESDETAIL_VIEW` | View Sale Details | Implicit grant | Assignment-controlled | Assignment-controlled | No Sales screen/API; matrix execution not run |
| Sales | `SALESDETAIL_ADD` | Add Sale Detail | Implicit grant | Assignment-controlled | Assignment-controlled | No Sales screen/API; matrix execution not run |
| Sales | `SALESDETAIL_EDIT` | Edit Sale Detail | Implicit grant | Assignment-controlled | Assignment-controlled | No Sales screen/API; matrix execution not run |
| Sales | `SALESDETAIL_DELETE` | Delete Sale Detail | Implicit grant | Assignment-controlled | Assignment-controlled | No Sales screen/API; matrix execution not run |
| Reports | `REPORT_TOP_CUSTOMERS` | Top Customers | Implicit grant | Assignment-controlled | Assignment-controlled | No Reports screen/API; matrix execution not run |
| Reports | `REPORT_PRODUCT_MASTER_LIST` | Product Master List | Implicit grant | Assignment-controlled | Assignment-controlled | No Reports screen/API; matrix execution not run |
| Reports | `REPORT_TOP_PRODUCTS` | Top Products | Implicit grant | Assignment-controlled | Assignment-controlled | No Reports screen/API; matrix execution not run |
| Reports | `REPORT_ACTIVE_EMPLOYEES` | Active Employees | Implicit grant | Assignment-controlled | Assignment-controlled | No Reports screen/API; matrix execution not run |
| Reports | `REPORT_ALL_EMPLOYEES` | All Employees | Implicit grant | Assignment-controlled | Assignment-controlled | No Reports screen/API; matrix execution not run |
| Reports | `REPORT_EMPLOYEE_JOB_HISTORY` | Employee Job History | Implicit grant | Assignment-controlled | Assignment-controlled | No Reports screen/API; matrix execution not run |
| Reports | `REPORT_TOP_SALES` | Top Sales | Implicit grant | Assignment-controlled | Assignment-controlled | No Reports screen/API; matrix execution not run |

**Catalogue counts:** Customer 3, Product 6, Human Resources 13, Sales 7, Reports 7; **36 total**. To execute the DB portion, query `public.v_user_effective_rights` for each fixture and compare every active `right_code` with the expected grant state above. For Admin/User, verify both an active assignment and a missing/Inactive assignment for each code. The verification SQL asserts the catalogue totals and that Superadmin receives 36 implicit rights, but it does not execute this full three-role-by-36-right assignment matrix.

## UI guardrail cases

| ID / scenario | Preconditions and steps | Expected result | Actual result / evidence |
| --- | --- | --- | --- |
| UI-01 — Dashboard navigation | Sign in as `SA-01`, `ADM-01`, then `USR-01`; inspect the dashboard sidebar. | User Management link appears only for approved, active, unblocked Admin/Superadmin. | **Not run in browser.** Source condition is `canCreateUsers` in [dashboard page](web/app/dashboard/page.tsx); automated tests cover the access helper, not rendered UI. |
| UI-02 — Direct page access | With `USR-01`, navigate directly to `/dashboard/users`; repeat signed out and with `SA-01`/`ADM-01`. | User redirects to `/dashboard`; signed-out visitor redirects to `/login`; approved Admin/Superadmin can open the page. | **Not run in browser.** Source contains these guards in [User Management page](web/app/dashboard/users/page.tsx). |
| UI-03 — Rights dialog | Open rights management for a permitted target as Admin and Superadmin; attempt to change a selection and save. | Catalogue and assignments load for an eligible target. Draft controls update locally; Save remains disabled and no permission mutation occurs while policy is pending. | **Not run in browser.** [Rights Management component](web/components/rights-management.tsx) disables Save; POST returns 409 `policy_pending`. |
| UI-04 — Module menus/actions | Inspect Customer, Product, Human Resources, Sales, and Reports pages and action controls. | Each implemented menu/action is visible only when the corresponding right is granted; otherwise hidden or disabled. | **Not applicable / blocked:** these module pages and action controls are not present in the current `web/app` tree. Do not report UI passes for seeded catalogue labels. |

## API verification plan and source-defined responses

All statuses/bodies below are the response branches defined in this commit's route handlers; they are **expected results, not observed HTTP transcripts**. For every applicable endpoint, repeat with no session, an expired session, a signed-in `USR-01`, `ADM-01`, and `SA-01`. Record the actual status and redacted JSON body when executed.

| Endpoint / request | Role or condition | Expected status and redacted response | Actual result |
| --- | --- | --- | --- |
| `GET /api/admin/users` | No session / expired session | `401` — `{"error":"Sign in with an approved Admin or Superadmin account."}` | Not run |
| `GET /api/admin/users` | `USR-01` (approved User) | `403` — `{"error":"Only an approved, active Admin or Superadmin may view users."}` | Not run; source-enforced in [users route](web/app/api/admin/users/route.ts) |
| `GET /api/admin/users` | `ADM-01` or `SA-01` | `200` with a role-scoped user list | Not run |
| `POST /api/admin/users` | No session / expired session; User; Admin/Superadmin | `401` for no session; `403` for User; `201` for eligible Admin/Superadmin with valid fixture data | Not run |
| `GET /api/admin/approvals` | No session / expired session; Admin/User; Superadmin | `401`; `403`; `200` respectively | Not run; route uses [Superadmin guard](web/lib/superadmin-route.ts) |
| `PATCH /api/admin/approvals/{id}` | No session / expired session; Admin/User; Superadmin with valid pending decision | `401`; `403`; `200` with approval status | Not run; invalid body is `400`, no-longer-pending target is `409` |
| `PATCH /api/admin/users/{id}` | No session / expired session; User; authorized Admin/Superadmin | `401`; `403`; `200` for an allowed name/block update or eligible Superadmin role change | Not run; malformed change is `400`; ineligible role target or protected Superadmin is `409` (Admin cannot change roles: `403`) |
| `GET /api/admin/users/{id}/rights` | No session / expired session; User; authorized Admin/Superadmin target | `401`; `403`; `200` with active modules/rights | Not run |
| `POST /api/admin/users/{id}/rights` | No session / expired session; User; Admin/Superadmin with valid selection | `401`; `403`; `409` with `{"error":"Rights changes are disabled pending Project Owner authorization-policy approval.","code":"policy_pending"}` | Not run; no write should occur |
| `POST /api/admin/approvals`, `PUT`/`DELETE /api/admin/users/{id}`, unsupported methods on approval or rights routes | Any role | Expected `405 Method Not Allowed` because the route does not export that method | Not run; exact framework response body not observed |
| Any protected endpoint above | Missing or expired session | Expected `401` with that route's sign-in error; no protected data or write | Not run |
| Per-right business API calls for the 36 catalogue codes | Any role | No corresponding Customer/Product/HR/Sales/Reports API routes exist in this branch; a future route must enforce the effective right server-side | **Not applicable / blocked:** no endpoint to call |

**Important:** The rights-management POST is deliberately denied with HTTP 409 while authorization policy awaits Project Owner approval. Do not claim that Admin or Superadmin can successfully save grants. The Admin/Superadmin rights-writing unit tests explicitly assert that no RPC is called under the pending policy.

## Automated and SQL evidence

Reproduce the automated suite from the repository root:

```powershell
Set-Location web
npm test
```

Result on the tested commit: **78 tests, 78 passed, 0 failed**. Relevant unit cases include User Management role visibility, approval decisions, role promotion/demotion eligibility, protection of Superadmin accounts, rights catalogue loading, and rights writes remaining denied while policy is pending. These use mocked database clients and do not test HTTP status codes or rendered browser behavior.

The SQL script [user_management_verification.sql](db/verification/user_management_verification.sql) is the disposable-database verification entry point. It checks catalogue counts, implicit Superadmin access, user permission grant/revoke behavior, RLS/table privileges, and last-Superadmin database guardrails, then rolls back. **It was not run for this report** because PostgreSQL tooling/database access was unavailable. Attach its actual output before claiming database verification passed.

## Conclusion

The two original “Critical” failures are removed because the report supplied no reproducible evidence and the checked source implements both UI and API guards. Source inspection and 78 passing unit tests are not a substitute for browser/API execution. The 36-row matrix is complete as an expected policy matrix, but module UI/API checks and live effective-rights results remain unexecuted; permission writes are intentionally blocked pending policy approval. Update this report with sanitized screenshots, exact HTTP transcripts, and SQL output after running against the stated disposable test environment. Do not use production accounts or include credentials, cookies, tokens, or real personal email addresses.
