# Screen Inventory

## Review basis

Implementation status reflects source inspection of refreshed origin/main at 6c51fe58224032ada17dd318744fe80914ef9f3d. The current working branch is separate from that implementation baseline.

Authenticated module browser testing was not performed. The public `/login` entry page was captured at 1440 × 900, 768 × 1024, and 390 × 844; screenshots are in `evidence/shared/`. The user reports being logged in as Superadmin, but the computer-use runtime could not inspect that window. No Admin or User session was supplied. `web/.env.local` exists, but its contents and database target were not inspected; database safety is unverified and no query was made. “Available roles” below means role and permission presentation inferred from source, not a live authorization result.

## Shared public entry page

| Screen or workflow | Route/source | Status | Source roles | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|---|
| Public landing and sign-in entry | `/login`; `LoginPage`, `LandingPage`, `LoginForm` | Implemented in source | Unauthenticated visitor; no test account used | Initial render captured at 1440 × 900, 768 × 1024, and 390 × 844. Sign-in dialog state was not verified after client hydration. | Footer renders `Â©`; see UIX5-SHARED-003. The images show the initial public page only and contain no record data. |

## Customers

| Screen or workflow | Route/source | Status | Source roles | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|---|
| Customer list, search, status filter | /dashboard/customers; CustomerList | Implemented | User with effective Customer access; Admin/Superadmin receive implicit active rights | Not reviewed / source rules only | Source observations; shared horizontal table wrapper |
| Customer add/edit form | CustomerList | Implemented | Buttons depend on effective ADD/EDIT rights | Not reviewed / source rules only | Address is marked required although the schema permits NULL and the approved wireframe labels it optional; see UIX5-CUS-001 |
| Deactivate/restore | CustomerList and customer API | Implemented in source | Delete action follows right; restore is Admin/Superadmin in source policy | Not reviewed / source rules only | No browser confirmation or success-state check |
| Separate customer detail screen | No distinct route/component identified | Not found | Not established | Not reviewed | Details appear in list and form; no standalone detail page was located |

## Products

| Screen or workflow | Route/source | Status | Source roles | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|---|
| Product list, search, status filter | /dashboard/products; ProductList | Implemented | User with effective Product access; Admin/Superadmin receive implicit active rights | Not reviewed / source rules only | Source contains loading, error, empty, and no-match states |
| Product add/edit form | ProductList | Implemented | Buttons depend on effective ADD/EDIT rights | Not reviewed / source rules only | Form uses Product Code, Description, and Unit |
| Price History | ProductList and PriceHistory | Implemented in source | Product module access and separate price action rights | Not reviewed / source rules only | No rendered state or historical-price behavior verified |
| Deactivate/restore | ProductList and product API | Implemented in source | Delete action follows right; restore is Admin/Superadmin in source policy | Not reviewed / source rules only | No browser confirmation or output-state check |

## Human Resources

| Screen or workflow | Route/source | Status | Source roles | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|---|
| Department list and management | /dashboard/departments; DepartmentList | Implemented | Department access; role/right branches in source | Not reviewed / source rules only | Issue #146 is closed; closure alone is not proof of runtime behavior |
| Job list and management | /dashboard/jobs; JobList | Implemented | HR access; Admin/Superadmin implicit action rights and User grants in source | Not reviewed / source rules only | Issue #147 is closed; no browser behavior verified |
| Employee list, search, status filter | /dashboard/employees; EmployeeList | Implemented | HR access; Admin/Superadmin status filter and status/stamp fields; Users active-only in source | Not reviewed / source rules only | PR #230 is merged and has an approved UI review for its list scope |
| Employee create/edit | /dashboard/employees; EmployeeList; employee detail and collection APIs | Implemented in source | ADD_EMPLOYEE/EDIT_EMPLOYEE rights and role branches | Not reviewed / source rules only | Form includes separation date and status-related handling; browser behavior was not verified |
| Employee status and separation-date management | EmployeeList and employee APIs | Implemented in source for current status/separation fields | Role/right branches; regular Users receive active-only data | Not reviewed / source rules only | Status and separation date must remain distinct; browser transitions were not verified |
| Employee profile | No profile route/component identified | Not found | Not established | Not reviewed | Developer issue #152 remains open |
| Employee Job History and salary | No route/component/API identified | Not found | JOBHISTORY_VIEW exists in the catalogue; display access unavailable to test | Not reviewed | Developer issues #151–#153 remain open. Salary is not shown in Employee list source |

## Sales

| Screen or workflow | Route/source | Status | Source roles | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|---|
| Sales list and New Sale header | /dashboard/sales; generic module route | Placeholder | Users with effective Sales module access can reach the path in source policy | Not reviewed | No Sales component or API was found in main; UIX5-SAL-001 |
| Sale line items, pricing, totals, and validation | No implementation identified | Not found | Not established | Not reviewed | Issues #154, #155, and #160 remain open; no live data was used |

## Reports

Each route below resolves through the Reports module path but displays the generic permission-description placeholder. There are no report-specific screens, result tables, filters, export controls, or report APIs in the reviewed source.

| Required report | Permission code | Status | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|
| Product Master List | REPORT_PRODUCT_MASTER_LIST | Placeholder | Not reviewed | UIX5-REP-001 |
| Active Employees | REPORT_ACTIVE_EMPLOYEES | Placeholder | Not reviewed | UIX5-REP-001 |
| All Employees | REPORT_ALL_EMPLOYEES | Placeholder | Not reviewed | UIX5-REP-001 |
| Employee Job History | REPORT_EMPLOYEE_JOB_HISTORY | Placeholder | Not reviewed | Also requires JOBHISTORY_VIEW for protected history and salary; no report UI exists to verify |
| Top Customers | REPORT_TOP_CUSTOMERS | Placeholder | Not reviewed | Ranking behavior not observed |
| Top Products | REPORT_TOP_PRODUCTS | Placeholder | Not reviewed | Ranking behavior not observed |
| Top Sales | REPORT_TOP_SALES | Placeholder | Not reviewed | Ranking behavior not observed |

Issues #157 and #158 remain open. Report rights in the canonical catalogue do not prove implementation or runtime enforcement.

## User Management

| Screen or workflow | Route/source | Status | Source roles | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|---|
| User account directory | /dashboard/users; UserManagement | Implemented in source | Admin and Superadmin, gated by server page | Not reviewed / source rules only | Names, email, role, status, and available actions source-inspected |
| Add/edit account form | UserManagement | Implemented in source | Admin/Superadmin role policy | Not reviewed / source rules only | No credential values were copied into evidence |
| Rights management | Rights Management component | Implemented in source | Role-specific rights management policy | Not reviewed / source rules only | No live role comparison performed |
| Pending approvals | SuperadminApprovalPanel | Implemented in source | Admin/Superadmin page composition; action policy not live-tested | Not reviewed / source rules only | Source path inspected |
| Notification outbox status/retry | SuperadminApprovalPanel and admin APIs | Implemented in source | Superadmin-specific actions in source | Not reviewed / source rules only | No notifications or retries were triggered |

## Superadmin Audit Viewer

| Screen or workflow | Route/source | Status | Source roles | Browser / responsive review | Evidence and notes |
|---|---|---|---|---|---|
| Audit Log viewer | No route, component, or audit query API found | Not found | Eligible Superadmin access cannot be confirmed in the app | Not reviewed | Assessed separately from User Management; issue #143 remains open for DB Admin confirmation; see UIX5-AUD-001 |

## Cross-screen coverage

- The shared sidebar and page shells were source-inspected.
- CSS defines horizontal table scrolling and a narrow-screen horizontal navigation treatment. Those ERP-module layouts were not rendered. The public entry page alone was captured at 1440 × 900, 768 × 1024, and 390 × 844.
- Source contains loading, empty, validation, error, and success states. Those states were not exercised in a browser.
- Focus order, visible focus, keyboard behavior, contrast, screen-reader announcements, and touch target size were not tested.
