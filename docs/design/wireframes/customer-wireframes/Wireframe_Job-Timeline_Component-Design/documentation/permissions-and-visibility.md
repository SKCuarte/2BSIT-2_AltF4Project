# Job History Permissions and Record Visibility

## Permission gate

The canonical Human Resources right is `JOBHISTORY_VIEW` (`View Job History`) in `db/seeds/030_rights_catalogue.sql`. It controls access to job-history details, including protected salary information.

The wireframes show an access check before any history detail is displayed. The restricted state contains no history dates, job titles, department names, salary values, history status, or history stamps. It does not place protected details in tooltips, hidden elements, expandable areas, or blurred content.

The effective right must be checked for every viewer. An Admin role by itself does not authorize access. Existing rights documentation describes Admin and User grants as assignment-controlled and Superadmin as receiving active catalogue rights implicitly. The wireframe does not add a role exception; it shows the `JOBHISTORY_VIEW` gate as the controlling condition for every role.

## Which history records appear

| Viewer state | Job-history records | Status and stamp details |
| --- | --- | --- |
| Regular User with `JOBHISTORY_VIEW` | Active records only | Not shown in the Regular User example |
| Admin with effective `JOBHISTORY_VIEW` | Active and inactive records may be shown | May be shown when authorized; represented in the administrative example |
| Superadmin with effective `JOBHISTORY_VIEW` | Active and inactive records may be shown | May be shown when authorized; follows the same visible permission gate |
| Any viewer without `JOBHISTORY_VIEW` | No job-history records or details | No history status or stamp details |

The Admin/Superadmin example uses illustrative records because the current sample data has no inactive `JOBHISTORY` rows. Its labels identify the data as illustrative.

## Keep status fields distinct

- **Employee status** belongs to the `EMPLOYEE` record.
- **Job-history record status** belongs to an individual `JOBHISTORY` row.
- **Permission status** is whether `JOBHISTORY_VIEW` is effective for the current viewer.

These values are not interchangeable. The authorized administrative example shows an Active employee and one Inactive job-history record to make the distinction visible.

## Salary handling

Salary is not part of the timeline entry and is omitted from all wireframe states. This default presentation does not grant access to salary for an unauthorized viewer; salary access remains behind the established `JOBHISTORY_VIEW` rule.

## Management actions

The Job Timeline itself has no add, edit, delete, or restore controls. No new rights are proposed. If management controls are added in a later scope, use only the existing `JOBHISTORY_ADD`, `JOBHISTORY_EDIT`, and `JOBHISTORY_DELETE` catalogue entries. The repository does not define a separate Restore right, so restoration behavior would need clarification before it is designed.

## Source notes

The right code and label come from `db/seeds/030_rights_catalogue.sql`. Expected role-right behavior is described by `docs/design/specifications/User-Management-Design.md` and `docs/testing/S1/S1-TST-04-Permission-Matrix.md`; S1-TST-04 notes that its HR rights matrix was not live-tested because the HR application screens and APIs were absent from that test scope. The Student Guide is not checked into the repository. Issue #165 supplies the Regular User and Admin/Superadmin record-visibility conventions used by these static examples.
