# All Employees

**Purpose:** Review the broader employee listing while keeping logical status separate from separation date.

**Screen:** Reports → All Employees. Right: REPORT_ALL_EMPLOYEES (present in the canonical catalogue).

**Displayed fields:** Employee ID, display name, hire date, separation date, employee status, and record stamp. Sources are EMPLOYEE.employee_id, first_name, last_name, hire_date, sep_date, status, and stamp.

**Visibility:** The example is an authorized Admin/Superadmin view with Active and Inactive records. Open task #157 says Regular Users receive Active rows only. Inactive status does not mean an employee separated; sep_date does not determine the logical status.

**Filters and sort:** No report-specific filter or sort order is confirmed. User role visibility is not an editable report filter.

**Empty and output states:** The page has a no-results state and Print / Save as PDF actions. Output preserves the same record and field restrictions as the screen.

**Open decisions:** Confirm whether Regular Users may access this report, the role/status/stamp policy, additional filters, and ordering.
