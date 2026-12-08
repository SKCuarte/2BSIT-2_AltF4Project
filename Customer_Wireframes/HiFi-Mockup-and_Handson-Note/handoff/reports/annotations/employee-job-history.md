# Employee Job History

**Purpose:** Read-only review of effective-dated employee job and department assignments.

**Screen:** Reports → Employee Job History. This report requires REPORT_EMPLOYEE_JOB_HISTORY; the canonical Job History right is JOBHISTORY_VIEW (“View Job History”).

**Two independent access checks:** Open task #157 requires both rights before any Job History or salary data is exposed. With the report right but no JOBHISTORY_VIEW, show only the restricted notice. Without the report right, show only the report access notice. No salary value appears in either state. No separate salary permission is introduced.

**Displayed fields in the authorized example:** Employee ID (JOBHISTORY.employee_id), Employee Name (EMPLOYEE.first_name/last_name), Job Title (JOB.job_title), Department (DEPARTMENT.department_name), Effective Date (JOBHISTORY.effective_date), Salary (JOBHISTORY.salary), History Status (JOBHISTORY.status), and Record Stamp (JOBHISTORY.stamp). Related labels are joined through JOBHISTORY.job_id and department_id.

**Visibility:** User history is Active-only. Authorized Admin/Superadmin viewers may see Inactive rows and status/stamp details under the open developer rule. Salary is shown only in the illustrative state with both rights. Export is hidden in restricted states and retains only authorized fields.

**Filters and sorting:** No report filter is confirmed; Employee ID is only a question. The example follows the existing Job Timeline’s newest-first effective_date convention, pending confirmation for this report. Future-effective history must not be treated as current.

**Empty state:** No matching history is shown; the message does not disclose protected employee values.

**Open decisions:** Confirm the two-right policy, roles allowed to view salary, whether salary belongs in the report, inactive-row visibility, filters, and ordering.
