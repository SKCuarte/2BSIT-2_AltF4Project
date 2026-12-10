# Active Employees

**Purpose:** Show employees with EMPLOYEE.status = Active, as specified by open task #157.

**Screen:** Reports → Active Employees. Right: REPORT_ACTIVE_EMPLOYEES (present in the canonical catalogue).

**Displayed fields:** Employee ID, name, hire date, separation date, logical status, and record stamp. Sources are EMPLOYEE.employee_id, first_name, last_name, hire_date, sep_date, status, and stamp. Name is a display-only combination of the two stored name fields.

**Filter behavior:** Active status is the report rule, not a user-entered filter. The task explicitly says not to filter by sep_date. Additional filters are not approved.

**Visibility:** Example rows use the checked-in sample fixture. User rows remain Active-only; status and stamp visibility follows the role convention stated in open developer tasks. This does not imply the report/API access has been implemented or tested.

**Empty and output states:** The page has a no-results state and Print / Save as PDF actions. Export must preserve the on-screen field and record visibility.

**Open decisions:** Confirm exact fields, status/stamp visibility, sort order, and whether additional filters are needed.
