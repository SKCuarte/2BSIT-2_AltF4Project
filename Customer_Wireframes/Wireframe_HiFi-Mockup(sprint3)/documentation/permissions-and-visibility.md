# Permissions and Record Visibility

The canonical right codes come from `db/seeds/030_rights_catalogue.sql`. This document does not add rights. Controls shown in Admin examples require the named right to be effective; Admin status alone is not permission. Existing policy states that Superadmin receives active catalogue rights implicitly, while Admin and User rights are assignment-controlled. The repository's S1-TST-04 matrix is an expected policy reference and states that HR screens/APIs were not live-tested in its scope.

## Existing rights and controls

| Control | Existing right | Visible when | Unauthorized state | Open issue |
| --- | --- | --- | --- | --- |
| Create Department | `DEPARTMENT_ADD` | Effective right is true. | Hide Create action; direct route must be denied by the application. | List/View access itself has no dedicated right. |
| Edit Department | `DEPARTMENT_EDIT` | Effective right is true. | Hide Edit action; deny direct route/API. | None beyond unresolved list authorization. |
| Deactivate Department | `DEPARTMENT_DELETE` | Only after project owner confirms Delete maps to logical deactivation and the effective right is true. | Hide action until mapping and right are confirmed. | Proposed mapping in S3-UIX-01. |
| View/list Department | No View right exists. | Do not infer from Admin/Superadmin role. Requires an approved read policy. | Show restricted/appropriate access state; don't expose list data. | Unresolved. |
| Restore Department | No Restore right exists. | No enabled Restore action. | Show unavailable state only in design review. | Unresolved; Delete does not imply Restore. |
| Create Job | `JOB_ADD` | Effective right is true. | Hide Create action; deny direct route/API. | List/View access itself has no dedicated right. |
| Edit Job | `JOB_EDIT` | Effective right is true. | Hide Edit action; deny direct route/API. | None beyond unresolved list authorization. |
| Deactivate Job | `JOB_DELETE` | Only after project owner confirms Delete maps to logical deactivation and the effective right is true. | Hide action until mapping and right are confirmed. | Proposed mapping in S3-UIX-01. |
| View/list Job | No View right exists. | Do not infer from Admin/Superadmin role. Requires an approved read policy. | Show restricted/appropriate access state; don't expose list data. | Unresolved. |
| Restore Job | No Restore right exists. | No enabled Restore action. | Show unavailable state only in design review. | Unresolved; Delete does not imply Restore. |
| Create Employee | `EMPLOYEE_ADD` | Effective right is true. | Hide Create action; deny direct route/API. | Employee list/profile read policy is unresolved. |
| Edit Employee | `EMPLOYEE_EDIT` | Effective right is true. | Hide Edit action; deny direct route/API. | Employee list/profile read policy is unresolved. |
| Deactivate Employee | `EMPLOYEE_DELETE` | Only after project owner confirms Delete maps to logical deactivation and the effective right is true. | Hide action until mapping and right are confirmed. | Proposed logical-deactivation mapping; no Restore right. |
| View/list/profile Employee | No Employee View right exists. | Do not infer from Admin/Superadmin role. Requires an approved read policy. | Restricted state should avoid Employee data. | Unresolved. |
| View Job History | `JOBHISTORY_VIEW` | Effective right is true for every role. | Do not render dates, titles, departments, salary, history status, or stamps; use restricted state. | No role-based bypass. |
| Add Job History | `JOBHISTORY_ADD` | Only if a future Job History management control is in scope and right is effective. Not used by this timeline. | Hide/deny the future control. | No timeline add control is designed. |
| Edit Job History | `JOBHISTORY_EDIT` | Only if a future Job History management control is in scope and right is effective. Not used by this timeline. | Hide/deny the future control. | No timeline edit control is designed. |
| Delete Job History | `JOBHISTORY_DELETE` | Only if a future Job History management control is in scope and right is effective. Not used by this timeline. | Hide/deny the future control. | No timeline delete control is designed. |

## Visibility rules

| Viewer scenario | Department, Job, Employee records | Status/stamp | Job History |
| --- | --- | --- | --- |
| Regular User | Active records only, if read/list access is separately authorized. | Hidden. | If `JOBHISTORY_VIEW` is effective, active history rows only; status/stamp are omitted in the regular view. |
| Admin | May see active and inactive records only when read/list authorization is established. | May see status/stamp when authorized. | Requires effective `JOBHISTORY_VIEW`; may see inactive rows and row status/stamp when authorized. |
| Superadmin | Same visible permission gate; existing rights policy gives implicit active catalogue rights. | May see status/stamp only under the applicable visibility convention. | Still check `JOBHISTORY_VIEW`; inactive rows/status/stamp may be shown when authorized. |
| Any role without `JOBHISTORY_VIEW` | Employee read policy still applies. | No Job History status/stamp. | No history details at all, including hidden DOM content, tooltip, blur, or expandable content. |

## Separation date and Employee status

`EMPLOYEE.sep_date` is the date an employee left the company. `EMPLOYEE.status` is the logical record state (`Active` or `Inactive`). The fields are displayed separately and neither is automatically derived from the other. The Employee form date check only enforces `sep_date >= hire_date` when a separation date is supplied.

## Stamp and effective date

- A `stamp` is latest-action metadata. It is not a hire date, separation date, effective date, or timeline sorting field.
- Job Timeline entries sort by `JOBHISTORY.effective_date` descending. Equal effective dates have no schema-defined tie-breaker; confirm one with the project owner.
- Department/Job/Employee stamps are not editable form fields. Administrative metadata is not exposed in Regular User examples.

## Protected fields and data absent from restricted mockups

The Job History restricted HTML contains only the access notice. It contains no date, job title, department, salary, record status, or stamp from a protected row. Salary is omitted from all timeline variants. The authorized Admin timeline uses an explicitly labeled illustrative inactive row because the sample migration does not seed an inactive Job History row.
