# Report Permissions and Access

## Canonical report rights

Each report has its own right in db/seeds/030_rights_catalogue.sql. Do not reuse one report right to authorize another report.

| Report | Permission code | In catalogue | Entry point | Restricted state |
| --- | --- | --- | --- | --- |
| Product Master List | REPORT_PRODUCT_MASTER_LIST | Yes | Reports → Product Master List | Explain this report requires its own permission; show no product rows |
| Active Employees | REPORT_ACTIVE_EMPLOYEES | Yes | Reports → Active Employees | Explain this report requires its own permission; show no employee rows |
| All Employees | REPORT_ALL_EMPLOYEES | Yes | Reports → All Employees | Explain this report requires its own permission; show no employee rows |
| Employee Job History | REPORT_EMPLOYEE_JOB_HISTORY | Yes | Reports → Employee Job History | Explain report access is required; show no Job History or salary values |
| Top Customers | REPORT_TOP_CUSTOMERS | Yes | Reports → Top Customers | Explain this report requires its own permission; show no ranking data |
| Top Products | REPORT_TOP_PRODUCTS | Yes | Reports → Top Products | Explain this report requires its own permission; show no ranking data |
| Top Sales | REPORT_TOP_SALES | Yes | Reports → Top Sales | Explain this report requires its own permission; show no ranking data |

The report links in the prototype are a navigation index for design review. Whether production hides an unavailable report link or leaves it visible with a restricted destination is unresolved; direct unauthorized access must still be denied. A catalogue entry proves that the right is defined. It does not prove that a screen, report query, API check, or print/PDF authorization has been implemented or tested. S1-TST-04 explicitly reports that report surfaces were absent and the permission matrix was not runtime-tested.

## Effective access conventions

- Eligible Superadmin: active catalogue rights are implicit according to the role documentation.
- Admin and User: an active assignment controls each right. Role name alone does not grant report access.
- Account eligibility is separate: approval, Active account status, blocked state, active role, and effective right must be checked by the application.
- The reports are read-only. Report rights do not add, edit, delete, restore, or modify records.
- Print and Save as PDF must use the same result set and field visibility as the authorized on-screen report.

## Employee Job History

Open task #157 defines two independent checks before Job History or salary data is exposed:

1. REPORT_EMPLOYEE_JOB_HISTORY authorizes entry to the report.
2. JOBHISTORY_VIEW authorizes protected history details, including salary.

The canonical JOBHISTORY_VIEW label is “View Job History.” No separate salary permission exists. If the report right is present but JOBHISTORY_VIEW is not, show a restricted state without employee names, history dates, job/department labels, salary, status, or stamp. Without the report right, show the report restriction only. Both rights must remain effective for print/PDF output. Authorized Admin/Superadmin visibility of Inactive history/status/stamp follows the open task’s role rule; a Regular User sees Active history only.

This package does not claim the behavior is implemented. The task is open; confirm it remains the approved policy before development.

## Audit Log

The Audit Log has a separate, explicit eligible-Superadmin-only restriction. Its navigation entry appears only in the eligible Superadmin state. It is not placed in the ordinary Reports list and does not use a new permission code. Admin and User direct-access attempts show a generic restriction with no audit fields or records. Pending, inactive, blocked, or inactive-role Superadmin handling requires confirmation.