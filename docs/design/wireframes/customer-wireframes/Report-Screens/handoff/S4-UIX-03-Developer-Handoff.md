# S4-UIX-03 — Developer Handoff

## Scope and source status

This package contains standalone, editable HTML/CSS wireframes for seven read-only reports and a separate Superadmin-only Audit Log screen. The prototypes are design references only. They do not call an API, calculate live results, or enforce access.

The Hope ERP Student Guide was not found in the repository or the reviewed Sprint 4 Documents folder. The report behavior below uses the checked-in schema, the Sprint 4 developer/database task descriptions, and the issue text for #170. Issues #157, #158, #140, #142, and #143 remain open, so task-defined behavior is labeled as an open task requirement rather than a verified implementation or formal approval.

The canonical report rights exist in db/seeds/030_rights_catalogue.sql. docs/testing/S1/S1-TST-04-Permission-Matrix.md says the report screens and APIs were not present or runtime-tested in its original scope. The rights catalogue and matrix therefore establish expected policy, not implemented access.

## Screens and states

| Screen | Wireframe | States |
| --- | --- | --- |
| Product Master List | wireframes/reports.html | Authorized results, no results, no report permission |
| Active Employees | wireframes/reports.html | Authorized results, no results, no report permission |
| All Employees | wireframes/reports.html | Authorized results, no results, no report permission |
| Employee Job History | wireframes/reports.html | Both rights effective, no results, report right only, no report permission |
| Top Customers | wireframes/reports.html | Illustrative ranked results, no results, no report permission |
| Top Products | wireframes/reports.html | Illustrative ranked results, no results, no report permission |
| Top Sales | wireframes/reports.html | Illustrative ranked results, no results, no report permission |
| Audit Log | wireframes/audit-viewer.html | Eligible Superadmin, Admin blocked, Regular User blocked, ineligible Superadmin |

Each report has a dedicated permission annotation in the wireframe. The Audit Log is separate from the ordinary report navigation, its navigation item appears only in the eligible Superadmin state, and it has no invented permission code.

## Shared report behavior

- Reports are read-only. There are no add, edit, delete, restore, or inline modification controls.
- A report is available only when its own report right is effective. A right for one report does not grant another.
- Superadmin receives active catalogue rights implicitly. Admin and User rights are assignment-controlled. Approval, account status, blocked status, and the effective right remain separate access gates.
- Print and Save as PDF open the browser print dialog. The user can choose Save as PDF there. Print styles retain the active report, criteria, and visible result state.
- The report access state must be enforced by the application before loading or returning data. A restricted state must not be bypassed by print or PDF output.
- Static values are identified as illustrative. Report fixtures come from checked-in migrations/seeds; Top report values are calculated from the checked-in sample sales using the rules described by open task issues.

## Report specifications

### 1. Product Master List

**Purpose:** Review product identity, unit, and logical status.

**Permission and access:** Requires REPORT_PRODUCT_MASTER_LIST. This right is present in the canonical catalogue. Admin/User assignments are independent; Superadmin receives active rights implicitly. The example shows an authorized Admin/Superadmin scope; Regular Users see Active records only under the open S4-DEV-04 visibility rule.

**Sources and fields:** PRODUCT.product_id (VARCHAR(6), stored), PRODUCT.product_name (VARCHAR(30), stored), PRODUCT.unit (VARCHAR(10), stored), and PRODUCT.status (VARCHAR(8), stored Active/Inactive). Status is a logical state, not physical deletion. The screen omits stamp and price because the Product Master List field list is not established by the Student Guide or a report specification.

**Filters:** No report filters are confirmed. The wireframe adds no category or status input. Product status visibility follows the role-based record visibility rule; it is not presented as a filter.

**Sorting and calculations:** No sort order or calculation is specified. Current Unit Price is omitted. If later approved, define the applicable as-of date and current-price rule before including PRICEHIST data. Migration 026 documents that inactive PRICEHIST rows remain eligible for historical as-of pricing; the current price field and its required status selection still need confirmation.

**Empty and output states:** The prototype provides a no-results state and Print / Save as PDF actions. Output retains only visible fields.

**Unresolved:** Confirm exact report columns, whether current unit price should appear, applicable filters, sorting, and the user-facing status/stamp visibility.

### 2. Active Employees

**Purpose:** List employees whose logical status is Active.

**Permission and access:** Requires REPORT_ACTIVE_EMPLOYEES, present in the canonical catalogue. Admin/User assignments are independent; Superadmin receives active rights implicitly. Open task #157 says Regular Users see Active rows only and authorized Admin/Superadmin viewers may see relevant status and stamp fields.

**Sources and fields:** EMPLOYEE.employee_id (VARCHAR(5)), first_name (VARCHAR(15)), last_name (VARCHAR(15)), hire_date (DATE), sep_date (nullable DATE), status (VARCHAR(8)), and stamp (VARCHAR(80)). Employee Name is a display label composed from first_name and last_name.

**Filters:** The report definition fixes EMPLOYEE.status = Active. Open task #157 explicitly says to filter by status, not sep_date. No additional UI filters are confirmed. Hire date, separation date, and logical status remain separate.

**Sorting and calculations:** No sorting rule is defined. No employee is marked active or inactive based on sep_date in the wireframe.

**Empty and output states:** The no-results state says no Active-status employee rows were found. Print/PDF output preserves the same fields and role visibility as the screen.

**Unresolved:** Confirm any additional filters, exact status/stamp visibility, ordering, and whether Employee Name formatting has a project convention.

### 3. All Employees

**Purpose:** Review employee records across logical Active and Inactive status values.

**Permission and access:** Requires REPORT_ALL_EMPLOYEES, present in the canonical catalogue. Admin/User assignments are independent; Superadmin receives active rights implicitly. Open task #157 says Users see Active records only; authorized Admin/Superadmin users may see Inactive rows and relevant status/stamp fields.

**Sources and fields:** EMPLOYEE.employee_id (VARCHAR(5)), first_name (VARCHAR(15)), last_name (VARCHAR(15)), hire_date (DATE), sep_date (nullable DATE), status (VARCHAR(8)), and stamp (VARCHAR(80)). Employee Name is display-only composition from first_name and last_name.

**Filters:** No report-specific UI filters are confirmed. Role-based visibility is not a user-selected filter.

**Sorting and calculations:** No sort order is defined. Active/Inactive is the stored logical status; sep_date is the date the employee left. Neither derives from the other.

**Empty and output states:** The prototype includes a no-results state. Admin/Superadmin example includes the seeded separated, Inactive employee. Print/PDF output applies the same record and field visibility as the screen.

**Unresolved:** Confirm whether Users may access this report at all, exact role and permission requirements for inactive rows, extra filters, sort order, and status/stamp visibility.

### 4. Employee Job History

**Purpose:** Review employee assignments across their effective dates.

**Permission and access:** Requires both REPORT_EMPLOYEE_JOB_HISTORY and JOBHISTORY_VIEW before returning or displaying Job History or salary data, as specified by open task #157. Both rights are separate checks. JOBHISTORY_VIEW is the canonical “View Job History” permission. There is no separate salary permission. Admin/User rights are assignment-controlled; Superadmin has active rights implicitly. User views are Active-only; authorized Admin/Superadmin views may include inactive history and status/stamp details under the open task rules.

**Sources and fields:** JOBHISTORY.employee_id (VARCHAR(5)); EMPLOYEE.first_name and last_name (VARCHAR(15) each); JOB.job_title (VARCHAR(20)); DEPARTMENT.department_name (VARCHAR(20)); JOBHISTORY.effective_date (DATE); JOBHISTORY.salary (NUMERIC(10,2), protected); JOBHISTORY.status (VARCHAR(8)); and JOBHISTORY.stamp (VARCHAR(80)). Job and department labels are joined through JOBHISTORY.job_id and department_id.

**Filters:** No filter is confirmed. An Employee ID filter is noted as a question but is not displayed as an approved control.

**Sorting and calculations:** The example follows the established Job Timeline convention of newest first by effective_date. Confirm whether the report should adopt the same ordering. Preserve all effective-dated rows. Do not label future-effective rows as current; the report does not derive a current assignment.

**Restricted states:** With the report right but no JOBHISTORY_VIEW, show only a permission notice. Do not render employee names, history dates, job or department labels, salary, status, or stamp. Without the report right, show only the report access notice. Neither restricted state includes salary values. With both rights, salary appears in the authorized sample because the open developer task requires JOBHISTORY_VIEW before salary disclosure.

**Empty and output states:** No-results state contains no history values. Print/PDF are available only to a user with both rights and retain exactly the authorized fields shown on screen.

**Unresolved:** Confirm that the open task’s two-right rule is the approved access baseline, confirm role-specific inactive-row visibility, whether salary should be included in this report at all, sort order, and whether an employee/date filter is allowed.

### 5. Top Customers

**Purpose:** Rank customers by total sales value over an inclusive date range.

**Permission and access:** Requires REPORT_TOP_CUSTOMERS, present in the canonical catalogue. Admin/User assignments are independent; Superadmin receives active rights implicitly. Customer visibility follows the open S4-DEV-05 rule: Users see Active records; authorized Admin/Superadmin viewers may see inactive records where applicable.

**Sources and fields:** CUSTOMER.customer_id (VARCHAR(10)) and customer_name (VARCHAR(100)); SALES.sale_id, sale_date, customer_id, and status; SALESDETAIL.sale_id, product_id, quantity (NUMERIC(10,2)), and status; PRICEHIST.effective_date and unit_price; PRODUCT.product_id, status, and unit. Rank and Total Sales Value are calculated, not stored.

**Filters:** Start Date and End Date, inclusive, plus Top N. The open tasks require a positive N and reject start dates after end dates. No date defaults or Top N defaults are shown. A maximum N, exact whole-number rule, and maximum/minimum validation contract remain unresolved.

**Calculation and sorting:** Open tasks #142 and #158 specify total sales value, descending. The task-level calculation is sum of active line quantities multiplied by the applicable price on each sale date, grouped by customer, using active sales and active sale details. Open task #140 says use the latest PRICEHIST row effective on or before sale_date, retain inactive price-history rows as historical prices, and do not silently drop missing prices or treat them as zero. The current migration 026 helper also filters current PRODUCT.status = Active, while task #140 says an Inactive current Product must not block historical price calculation; reconcile this discrepancy before implementation. Deterministic tie-breaking is required but the tie-break fields are not specified.

**Example:** The sample results use active fixture transactions T-001, T-002, and T-003. Amounts are illustrative calculations, not stored totals or live report output.

**Empty and output states:** No-results state asks the user to revise dates or N. Print/PDF output must include the selected period and N, and use the same access and visibility rules.

**Unresolved:** Confirm that open tasks #142/#158 are the current baseline; Top N limits/default and validation; tie-break fields; behavior for missing sale-date prices; and how inactive customer visibility applies to historical active sales.

### 6. Top Products

**Purpose:** Rank products by quantity sold over an inclusive date range.

**Permission and access:** Requires REPORT_TOP_PRODUCTS, present in the canonical catalogue. Admin/User assignments are independent; Superadmin receives active rights implicitly. Product visibility follows open task #158.

**Sources and fields:** PRODUCT.product_id (VARCHAR(6)), product_name (VARCHAR(30)), unit (VARCHAR(10)), and status (VARCHAR(8)); SALES.sale_date and status; SALESDETAIL.quantity (NUMERIC(10,2)), product_id, sale_id, and status. Rank and Quantity Sold are calculated.

**Filters:** Start Date and End Date, inclusive, plus Top N. The open tasks require positive N and reject an invalid date range. Date defaults and Top N defaults are not shown. Maximum N and exact integer/validation rules require confirmation.

**Calculation and sorting:** Open tasks #142 and #158 specify sum of active SALESDETAIL.quantity grouped by product for active SALES in the period, ranked descending. The stored unit is shown beside the quantity. No unit conversion is defined, so do not combine unlike units into one total. Deterministic tie-breaking is required; exact tie-break fields are unresolved.

**Example:** Quantities use checked-in fixture rows. Illustrative values are not a live query or default Top N result.

**Empty and output states:** No-results state asks the user to revise dates or N. Print/PDF output retains the selected filters, values, rank order, and access rules.

**Unresolved:** Confirm the open-task baseline, Top N constraints/default, tie-break fields, and whether quantity ranking across different unit types is acceptable without normalization.

### 7. Top Sales

**Purpose:** Rank transactions by calculated total over an inclusive date range.

**Permission and access:** Requires REPORT_TOP_SALES, present in the canonical catalogue. Admin/User assignments are independent; Superadmin receives active rights implicitly.

**Sources and fields:** SALES.sale_id (VARCHAR(8)), sale_date (DATE), customer_id, employee_id, and status; CUSTOMER.customer_name; EMPLOYEE.first_name and last_name; SALESDETAIL.quantity and status; PRICEHIST.effective_date and unit_price. Rank and Transaction Total are calculated. Customer and Employee are display labels from the referenced tables.

**Filters:** Start Date and End Date, inclusive, plus Top N. The open tasks require a positive N and reject start dates after end dates. No date or Top N default is shown. Maximum N and exact integer/validation rules require confirmation.

**Calculation and sorting:** Open tasks #142 and #158 specify total transaction value, descending. Calculate each active detail line as quantity multiplied by the applicable price on or before the sale date, then sum active lines for an active sale. Do not treat missing prices as zero or silently omit affected lines. Reconcile the current Product-status filter in migration 026 with open task #140 before implementation. Deterministic tie-breaking is required but not defined.

**Example:** T-001 through T-003 are active fixture sales. Inactive sale T-004 is excluded. Displayed totals are illustrative, not stored SALES fields.

**Empty and output states:** No-results state asks the user to revise dates or N. Print/PDF output preserves filters and the same data/authorization rules.

**Unresolved:** Confirm the open-task baseline; Top N constraints/default; tie-break fields; missing-price behavior; date/time interpretation; and what to show when a sale total is incomplete.

## Field reference

All report fields shown in the prototypes are mapped here. Data types follow db/migrations/001_hope_base_structure.sql unless otherwise stated. “Stored” means the field is read from the named table; “calculated” means it is derived for display.

| Report / label | Source | Type | Stored or calculated | Access / approval |
| --- | --- | --- | --- | --- |
| Product ID | PRODUCT.product_id | VARCHAR(6) | Stored | REPORT_PRODUCT_MASTER_LIST; catalogue field |
| Product Name | PRODUCT.product_name | VARCHAR(30), nullable | Stored | Same report right |
| Unit | PRODUCT.unit | VARCHAR(10), nullable | Stored | Same report right |
| Status | PRODUCT.status | VARCHAR(8) | Stored logical Active/Inactive status | Same report right; inactive rows depend on role visibility |
| Employee ID | EMPLOYEE.employee_id | VARCHAR(5) | Stored | Matching employee report right |
| Employee Name | EMPLOYEE.first_name + last_name | VARCHAR(15) + VARCHAR(15) | Display-only composition | Matching employee report right |
| Hire Date | EMPLOYEE.hire_date | DATE | Stored | Matching employee report right |
| Separation Date | EMPLOYEE.sep_date | DATE, nullable | Stored | Matching employee report right; distinct from status |
| Employee Status | EMPLOYEE.status | VARCHAR(8) | Stored logical Active/Inactive status | Matching employee report right; visibility varies by role |
| Record Stamp | EMPLOYEE.stamp | VARCHAR(80) | Stored latest-action metadata | Only where authorized role visibility permits; not a business date |
| Job Title | JOB.job_title via JOBHISTORY.job_id | VARCHAR(20), nullable | Stored related label | REPORT_EMPLOYEE_JOB_HISTORY and JOBHISTORY_VIEW |
| Department | DEPARTMENT.department_name via JOBHISTORY.department_id | VARCHAR(20), nullable | Stored related label | Both Job History rights |
| Effective Date | JOBHISTORY.effective_date | DATE | Stored | Both Job History rights |
| Salary | JOBHISTORY.salary | NUMERIC(10,2), nullable | Stored protected value | Both Job History rights; no value in restricted states |
| History Status | JOBHISTORY.status | VARCHAR(8) | Stored | Both Job History rights; inactive-row visibility follows role rule |
| History Record Stamp | JOBHISTORY.stamp | VARCHAR(80) | Stored | Both Job History rights; role visibility applies |
| Rank | From selected metric order | Integer-like position | Calculated display position | Matching Top report right |
| Total Sales Value | SALES + SALESDETAIL + PRICEHIST | NUMERIC-derived | Calculated; not stored in SALES | REPORT_TOP_CUSTOMERS |
| Quantity Sold | SALESDETAIL.quantity grouped by product | NUMERIC-derived | Calculated | REPORT_TOP_PRODUCTS |
| Sale ID | SALES.sale_id | VARCHAR(8) | Stored | REPORT_TOP_SALES |
| Sale Date | SALES.sale_date | DATE, nullable in base schema | Stored | REPORT_TOP_SALES |
| Customer | CUSTOMER.customer_name joined by SALES.customer_id | VARCHAR(100) | Stored related label | REPORT_TOP_SALES; visibility rules apply |
| Employee | EMPLOYEE.first_name + last_name joined by SALES.employee_id | VARCHAR(15) + VARCHAR(15) | Display-only composition | REPORT_TOP_SALES |
| Transaction Total | SALESDETAIL.quantity × applicable PRICEHIST.unit_price, summed by sale | NUMERIC-derived | Calculated; not stored | REPORT_TOP_SALES |

Current Unit Price, Product stamp, employee birth date/gender, product category, customer address/terms, and raw table stamps are not shown because no approved report field list requires them. Revisit only after the project confirms the report specification.

## Audit viewer handoff

The Audit Log is a separate screen, not a report-list item. Its navigation item is hidden in Admin, User, and ineligible Superadmin states. It is restricted by the task requirement to an eligible Superadmin. No new audit permission code is introduced. The role restriction must be enforced server-side; the static screen does not implement it.

The only audit schema in the repository is a CI fixture and a legacy SQL reference; neither is DB Admin approval. Base migration 001 explicitly excludes audit objects. Later migrations require pre-existing audit objects but do not establish the exact viewer schema. Open task #143 requires DB Admin confirmation and has no repository approval/comment. The Task 7 approval package records only partial DB Admin confirmation of audit identity generation; it does not approve the viewer payload, filters, or display columns.

The Audit Log table uses a single generic "Audit record fields" heading with the placeholder "Awaiting DB Admin confirmation" and a PROVISIONAL — REQUIRES DB ADMIN CONFIRMATION annotation. Candidate database fields are not rendered as table columns. The candidate names in the reference table below are retained only for internal traceability and must not be treated as an approved UI contract. Replace the generic placeholder only after Issue #143 confirms the Development schema and supported fields.

No audit records or sample field values are shown. Proposed filters remain disabled and labeled candidate. Raw before/after JSON is not displayed. Credentials, password hashes, tokens, API keys, secret keys, recovery tokens, and other unsafe authentication data must be removed by an approved field-level allowlist before any details are rendered.

**Internal candidate reference — not rendered as UI columns**

| Audit item | Candidate source | State |
| --- | --- | --- |
| Audit ID | audit_log.audit_id · CI fixture BIGINT | Candidate only |
| Affected Table | audit_log.table_name · CI fixture VARCHAR(30) | Candidate only |
| Action | audit_log.action · CI fixture VARCHAR(7) | Candidate only |
| Record Key | audit_log.record_key · CI fixture VARCHAR(60) | Candidate only |
| Previous Values | audit_log.old_values · CI fixture JSONB | Candidate only; raw values withheld |
| Updated Values | audit_log.new_values · CI fixture JSONB | Candidate only; raw values withheld |
| Actor | audit_log.action_by · CI fixture VARCHAR(50) | Candidate only |
| Action Time | audit_log.action_at · CI fixture TIMESTAMPTZ | Candidate only |

Candidate filters are inclusive date range, affected table, action, actor, and record key. They remain disabled and are not approved for implementation. The date/time-zone behavior, newest-first ordering, stable identifier, pagination, details view, safe display allowlist, and blocked/inactive Superadmin behavior require confirmation. Print and export controls are omitted.

## Responsive and print behavior

- Desktop: Hope, Inc. sidebar, report navigation, full tables, criteria panel, and visible output actions.
- Tablet: navigation moves above the content; filter fields wrap; tables retain readable columns with horizontal overflow when necessary.
- Mobile: navigation is horizontally scrollable; filters stack; tables become labeled data cards; long names and IDs wrap; actions remain full-size.
- Print/PDF: hide application navigation and prototype-only navigation, print the active report and applied criteria, and retain only visible fields/results. Do not print data from hidden report states. Salary must only appear in the both-rights authorized state.
- Audit Log is screen-only in this design. No print or export control is included pending confirmation.

## Prototype preview

Open wireframes/reports.html for the seven report screens. Use the report navigation and state buttons to switch screens. The Employee Job History screen includes both-rights, report-only, no-report, and no-results variants. Open wireframes/audit-viewer.html for the separate audit screen and Superadmin access states.