# S4-TST-03: Report Test Cases

## Status and scope

Test cases are documented for [issue #181](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/181).
The database report functions and rollback-only verification are implemented in
[migration #045](https://github.com/SKCuarte/2BSIT-2_AltF4Project/blob/main/db/migrations/045_report_queries.sql)
and [report_queries_verification.sql](https://github.com/SKCuarte/2BSIT-2_AltF4Project/blob/main/db/verification/report_queries_verification.sql).

The four Part 1 report pages and their server-protected API route are now
implemented. The remaining Top Customers, Top Products, and Top Sales reports
remain outside this implementation. Live browser, PDF, and non-Production
environment evidence have not been collected.

The TC3.3 Student Guide is not checked into this repository. Employee Job
History uses the fields from the existing report query and the checked-in
Employee Job History wireframe; its exact guide-specific layout remains
unverified.

## Approved behavior

- Rank Top Customers by total sales value from inclusive start/end dates.
- Rank Top Products by quantity sold.
- Rank Top Sales by transaction total.
- Include only Active sales and Active sale-detail rows.
- Resolve sales values with the shared sale-date price logic. Reject an Active
  line with an unresolved price rather than ranking an incomplete total.
- Sort tied Top report values by the stable ID in ascending order.
- Top N must be a positive integer. Start date must not follow end date.
- Reports are read-only and serve only `service_role`; direct report functions
  must verify the supplied `app_user.id` against the matching report right.
- Product Master List includes active and inactive products. Its current price
  is the latest applicable Price History row on or before the current business
  date, without excluding inactive products.
- Active Employees includes active, non-deleted employees whose `sep_date` is
  NULL. All Employees includes separated and non-separated employee records,
  with the existing Active/Inactive status convention.
- Employee Job History requires both `REPORT_EMPLOYEE_JOB_HISTORY` and the
  existing `JOBHISTORY_VIEW` permission before history or salary data is read.
- Print and Save as PDF use the browser print dialog and preserve the visible
  report title and rows while hiding navigation and action controls.

## Report and test matrix

Status values: **Passed (CI)**, **Pending implementation/CI**, or **Blocked**.

| ID | Report and scenario | Expected result | Status |
| --- | --- | --- | --- |
| RPT-001 | Product Master List: active/inactive products, current prices as of today, future and inactive price rows, direct/UI access. | Every product is included; price is the latest applicable `PRICEHIST` row with `effective_date <= current date`, regardless of product status. | **Passed (unit tests)** for active/inactive products and as-of selection. Live source totals remain unverified. |
| RPT-002 | Active Employees: null/non-null `sep_date`, Active/Inactive status, soft-deleted employee. | Include only Active, non-deleted employees with a NULL separation date. | **Passed (unit tests)** for filter and data projection. |
| RPT-003 | All Employees: separated/non-separated and Active/Inactive records; null and populated date fields. | Include all employee records, preserve separation dates, and apply existing soft-delete/status conventions. | **Passed (unit tests)** for separated and non-separated rows. |
| RPT-004 | Employee Job History: employee selection, effective-date ordering, future/inactive rows, salary, stamp, and no-history employee. | Return only the selected employee's effective-dated history, including actual status and audit fields, ordered oldest-to-newest by `effdate`. | **Passed (unit tests)** for selected employee data and empty history. Exact TC3.3 column/layout confirmation is **Blocked** because the guide is unavailable. |
| RPT-005 | Top Customers: date boundaries, Top N, tie by customer ID, inactive customer visibility, empty range, and unresolved source pricing. | Inclusive dates and positive N are enforced; customer value is descending and ties use customer ID; unresolved Active-line price fails rather than returning a partial total. | **Passed (CI)** for boundaries, Top N, ties, and status in existing database verification. Empty-range UI behavior remains **Blocked** — #158. |
| RPT-006 | Top Products: date boundaries, Top N, tie by product ID, inactive product status, empty range, and quantity source values. | Inclusive dates and positive N are enforced; quantity is descending and ties use product ID; inactive products and statuses remain visible only under approved visibility. | **Passed (CI)** for Top N, ties, and status in existing database verification. Empty-range and UI behavior remain **Blocked** — #158. |
| RPT-007 | Top Sales: date boundaries, Top N, tie by sale ID, inactive sale/detail exclusion, empty range, and unresolved source pricing. | Inclusive dates include both boundaries; only Active sale/details are ranked; unresolved pricing fails; ties use sale ID. | **Passed (CI)** for boundary and unresolved-price database behavior in existing verification. Empty-range/UI behavior remains **Blocked** — #158. |
| RPT-008 | Per-report rights for the four Part 1 reports: matching right, no right, unrelated report right; Employee Job History also checks HR visibility. | Only the matching report right opens each report; Employee Job History additionally requires `JOBHISTORY_VIEW`. Admin/Superadmin use the existing implicit report access. | **Passed (unit tests)** for role and report-right decisions; live permission assignments remain unverified. |
| RPT-009 | Direct API requests: unauthorized and authorized report routes. | API handlers recheck report access; unauthorized users receive 403 before report data is queried. | **Passed (route unit tests)** for denied requests and report data access; live browser/API requests remain unverified. |
| RPT-010 | Employee Job History salary visibility: REPORT employee right with/without JOBHISTORY_VIEW, and Admin/Superadmin effective rights. | Both report and HR rights are required for User history/salary data; unrelated report rights do not bypass HR visibility. Admin/Superadmin retain the existing implicit access. | **Passed (unit tests)** for report policy; live role assignments remain unverified. |
| RPT-011 | Print/Save as PDF for each Part 1 report. | Browser print dialog opens for both actions; print styling hides navigation and controls while retaining the title and report rows. | **Passed (static style test)**; browser print/PDF output not manually exercised. |
| RPT-012 | Boundary and empty-result cases: start=end, first/last date, no matching sales/history, Top N larger than result count, and no report fixture. | Boundary dates are inclusive; empty ranges return an empty report, not misleading totals or a fabricated rank. | Database Top boundary and Top N cases are **Passed (CI)**. Empty-result UI/export cases are **Blocked** — #157/#158. |
| RPT-013 | Synthetic non-Production run: record build, environment, data set, account rights, browser/API evidence, and screenshot/PDF exports. | Evidence is reproducible and every test result is distinguished from environment blocks. | **Blocked** — no non-Production account/database or PDF evidence was supplied. |

## Known implementation gaps

- The rights catalogue includes `REPORT_PRODUCT_MASTER_LIST`, but
  `045_report_queries.sql` defines no Product Master List report function.
- `report_employee_job_history` checks `REPORT_EMPLOYEE_JOB_HISTORY`; the
  application also checks `JOBHISTORY_VIEW` before querying history data.
- No live Supabase, browser, or Save-as-PDF run was performed for this change.
- The existing report verification covers database functions, date boundaries,
  Top N, stable tie-breaking, employee visibility, selected permissions, and
  server-only ACLs. It does not establish live UI behavior or PDF output.

## Execution record

| Check | Result |
| --- | --- |
| `db/verification/report_queries_verification.sql` | Existing rollback-only database verification covers employee reports, history effective rows, Top report boundaries/N/ties/statuses, selected denials, and protected ACLs. |
| `node --test lib/reports-data.test.mjs lib/reports-route.test.mjs` (from `web`) | Passed: 10 tests. |
| `node --test --test-name-pattern='Admin and Superadmin access the four implemented reports\|Users need the matching Reports right\|Report page and API routes use their existing report action' lib/dashboard-policy.test.mjs` (from `web`) | Passed: 3 report-permission tests. |
| `npm test` (from `web`) | 530 passed, 1 failed. The remaining failure is the existing `hasJobHistoryRight` test expecting Admin implicit access; that helper is unchanged by Part 1. |
| `npm run lint` / `npm run build` (from `web`) | Passed. |
| `git diff --check` | Passed. |
| Reports dashboard/browser | Implemented; live browser check not run. |
| Part 1 direct API tests | Implemented and unit-tested; live API/database check not run. |
| Print/Save as PDF | Browser print actions and print CSS implemented; browser PDF output not manually checked. |
| TC3.3 Student Guide | Not present in the repository; Employee Job History layout cannot be confirmed against it. |
| Synthetic non-Production end-to-end run | Blocked: no non-Production account/database or PDF evidence source was supplied. |

## Defect and follow-up policy

- File confirmed UI/API mismatches as separate issues. Include build/commit,
  environment, account right, request/route, reproduction steps, expected,
  actual behavior, and evidence.
- Keep policy-dependent cases blocked rather than approving inferred behavior.
- Keep the TC3.3 Employee Job History layout unverified until the guide or
  approved report specification is supplied.
- Re-run all live report scenarios after #157/#158 merge and link successful
  evidence to issue #181.
