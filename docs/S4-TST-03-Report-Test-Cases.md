# S4-TST-03: Report Test Cases

## Status and scope

Test cases are documented for [issue #181](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/181).
The database report functions and rollback-only verification are implemented in
[migration #045](https://github.com/SKCuarte/2BSIT-2_AltF4Project/blob/main/db/migrations/045_report_queries.sql)
and [report_queries_verification.sql](https://github.com/SKCuarte/2BSIT-2_AltF4Project/blob/main/db/verification/report_queries_verification.sql).

The report UI and direct application/API routes are not implemented. The Reports
dashboard entry is a placeholder, and no Print or Save-as-PDF implementation is
present. Live browser, PDF, and non-Production environment evidence remain
blocked until development implementation issues #157 and #158 are available.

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
- Employee master/all reports use the approved Active/Inactive employee
  visibility. Employee Job History and salary detail require both the report
  right and the approved HR visibility policy.
- Print and Save as PDF must preserve filters and expose no restricted data.

## Report and test matrix

Status values: **Passed (CI)**, **Pending implementation/CI**, or **Blocked**.

| ID | Report and scenario | Expected result | Status |
| --- | --- | --- | --- |
| RPT-001 | Product Master List: active and inactive products, status/stamp visibility, direct/UI access, and source totals. | Active users see only allowed active data; Admin/Superadmin behavior follows approved visibility. No `REPORT_PRODUCT_MASTER_LIST` database function currently exists. | **Blocked** — implementation issue #157; approved source and output contract must be wired. |
| RPT-002 | Active Employees: status and as-of date, separated employee whose status remains Active, inactive employee exclusion. | Active-status records are included even with a past separation date; Inactive records are excluded. | **Passed (CI)** in the existing rollback-only report verification. |
| RPT-003 | All Employees/Master List: Active and Inactive employees, status/stamp fields, no-history employee, and current eligible job/department. | All records follow approved visibility and current effective-dated job logic; future/inactive history is not current. | **Passed (CI)** for database behavior in `report_queries_verification.sql`; UI is **Blocked** — #157. |
| RPT-004 | Employee Job History: all effective-dated rows, future and inactive rows, employee/job/department status, salary, stamp, and no-history employee. | Report preserves every eligible history row and audit fields without using future rows as current. | **Passed (CI)** for database report rows in the existing verification. HR visibility must also require `JOBHISTORY_VIEW`; verify the implementation policy before a live UI pass. |
| RPT-005 | Top Customers: date boundaries, Top N, tie by customer ID, inactive customer visibility, empty range, and unresolved source pricing. | Inclusive dates and positive N are enforced; customer value is descending and ties use customer ID; unresolved Active-line price fails rather than returning a partial total. | **Passed (CI)** for boundaries, Top N, ties, and status in existing database verification. Empty-range UI behavior remains **Blocked** — #158. |
| RPT-006 | Top Products: date boundaries, Top N, tie by product ID, inactive product status, empty range, and quantity source values. | Inclusive dates and positive N are enforced; quantity is descending and ties use product ID; inactive products and statuses remain visible only under approved visibility. | **Passed (CI)** for Top N, ties, and status in existing database verification. Empty-range and UI behavior remain **Blocked** — #158. |
| RPT-007 | Top Sales: date boundaries, Top N, tie by sale ID, inactive sale/detail exclusion, empty range, and unresolved source pricing. | Inclusive dates include both boundaries; only Active sale/details are ranked; unresolved pricing fails; ties use sale ID. | **Passed (CI)** for boundary and unresolved-price database behavior in existing verification. Empty-range/UI behavior remains **Blocked** — #158. |
| RPT-008 | Per-report rights: each report with no right, matching right, and another report's right. | Matching right permits only that report; missing or unrelated rights fail server-side and UI/direct requests return denial. | **Passed (CI)** for several report/database cases; complete seven-report UI/API matrix remains **Blocked** — #157/#158. |
| RPT-009 | Direct requests: call report routes/functions as anonymous, authenticated User, Admin, and Superadmin. | No direct or unauthenticated access bypasses report and HR rights; protected tables and report functions are not exposed to `anon`/`authenticated`. | Database ACL and selected denial cases are **Passed (CI)**. UI/API direct-request coverage is **Blocked** — no report routes. |
| RPT-010 | Employee Job History salary visibility: REPORT employee right with/without JOBHISTORY_VIEW, and Admin/Superadmin effective rights. | Both report and HR rights are required for salary/history data; an unrelated report right does not bypass HR visibility. | **Blocked** — approved policy implementation must be verified. The migration currently checks only `REPORT_EMPLOYEE_JOB_HISTORY`; do not mark this as passed. |
| RPT-011 | Print/Save as PDF for every report: print and export after date-range/Top N and employee/HR filter selections. | Printed/PDF output matches displayed rows and selected filters and contains no unauthorized, future, inactive, or salary data beyond the approved policy. | **Blocked** — no print/PDF implementation or routes exist. |
| RPT-012 | Boundary and empty-result cases: start=end, first/last date, no matching sales/history, Top N larger than result count, and no report fixture. | Boundary dates are inclusive; empty ranges return an empty report, not misleading totals or a fabricated rank. | Database Top boundary and Top N cases are **Passed (CI)**. Empty-result UI/export cases are **Blocked** — #157/#158. |
| RPT-013 | Synthetic non-Production run: record build/commit, environment, data set, account rights, browser/API evidence, and screenshot/PDF exports. | Evidence is reproducible and every test result is distinguished from environment blocks. | **Blocked** — no report UI and no non-Production account/database setup. |

## Known implementation gaps

- The rights catalogue includes `REPORT_PRODUCT_MASTER_LIST`, but
  `045_report_queries.sql` defines no Product Master List report function.
- `report_employee_job_history` checks `REPORT_EMPLOYEE_JOB_HISTORY`, but
  issue #157 requires separate `JOBHISTORY_VIEW` approval before salary/history
  data is exposed. This policy must not be treated as implemented by the report
  right alone.
- The reports dashboard is a placeholder and does not expose direct report
  APIs or Print/Save as PDF controls.
- The existing report verification covers database functions, date boundaries,
  Top N, stable tie-breaking, employee visibility, selected permissions, and
  server-only ACLs. It does not establish UI behavior or PDF authorization.

## Execution record

| Check | Result |
| --- | --- |
| `db/verification/report_queries_verification.sql` | Existing rollback-only database verification covers employee reports, history effective rows, Top report boundaries/N/ties/statuses, selected denials, and protected ACLs. |
| Reports dashboard/browser | Blocked: reports module is not implemented. |
| Seven-report direct API matrix | Blocked: no report API routes are present. |
| Print/Save as PDF | Blocked: no implementation or route is present. |
| Synthetic non-Production end-to-end run | Blocked: no report UI, environment accounts, or PDF evidence source is available locally. |

## Defect and follow-up policy

- File confirmed UI/API mismatches as separate issues. Include build/commit,
  environment, account right, request/route, reproduction steps, expected,
  actual behavior, and evidence.
- Keep policy-dependent cases blocked rather than approving inferred behavior.
- Do not claim the HR salary/history policy passed until both
  `REPORT_EMPLOYEE_JOB_HISTORY` and `JOBHISTORY_VIEW` are verified with an
  authorized server-side implementation.
- Re-run all live report scenarios after #157/#158 merge and link successful
  evidence to issue #181.
