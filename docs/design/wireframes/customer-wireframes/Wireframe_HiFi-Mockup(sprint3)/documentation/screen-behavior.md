# Screen Behavior and Navigation

All controls are part of static HTML/CSS design references. No control authenticates a user, filters a live dataset, saves changes, deactivates a row, or enforces authorization. Local links between mockup pages work for review navigation only.

## Navigation

| Control | Expected implementation behavior | Current prototype behavior |
| --- | --- | --- |
| Human Resources sidebar | Opens the HR module permitted to the viewer. | Module links navigate between local list pages. |
| Breadcrumb | Returns to the parent module or profile context. | Entry points navigate to the local index. |
| Create button | Opens the create form only when the matching Add right is effective. | Opens the static create form. |
| Edit action | Opens the selected record form only when the matching Edit right is effective. | Opens an example edit form. |
| Profile action | Opens Employee Profile only when employee read access is resolved and granted. | Marked as an example/pending policy; profile read is unresolved. |
| Cancel / Back | Returns without saving. If unsaved-change prompts are later approved, use the confirmed policy. | Local link returns to the related list. |

## List controls

- Search text fields are positioned above the records. Department and Job examples name their ID and display-name fields. Employee search follows the S3-UIX-02 wireframe: Employee ID, first name, or last name. Exact matching behavior is unresolved.
- Status filters appear in administrative list examples. Regular User examples contain Active rows only and do not expose an inactive filter.
- Search and filter controls are static. Their presence does not specify a query API or guarantee that filtering works.
- Pagination is displayed as a static sample control. These mockups do not draw sortable headers. Confirm whether sorting is required and what the default order should be before implementation; page size and filter semantics also need confirmation.
- Empty-list state means no visible rows exist in the current authorized scope. No-match state means rows may exist but none match the current search. Do not treat these as the same server response.
- At mobile width, each table row becomes a labelled card. All data remain visible without horizontal clipping.

## Department and Job forms

- Create forms are opened from the list when `DEPARTMENT_ADD` or `JOB_ADD` is effective.
- Edit forms are opened from a row when `DEPARTMENT_EDIT` or `JOB_EDIT` is effective. The record ID remains read-only.
- Required markers match the current schema: Department ID and Job ID. Names/titles remain optional in the current database schema.
- A successful save should return to the corresponding list and provide the success message described in `field-validation.md`. These states are represented as static examples.
- Status is displayed separately from editable descriptive fields. New rows use the Active database default. Do not edit `status` in the ordinary create/edit form.
- Deactivate confirmation copy explains that the record becomes Inactive and remains stored with references preserved. The Delete-to-deactivation mapping remains unresolved; do not implement until confirmed.
- Restore remains unavailable until a project owner defines an authorization mapping. The mockups do not present an enabled Restore action or infer it from Delete.

## Employee forms and profile

- Create opens only with `EMPLOYEE_ADD`; edit opens only with `EMPLOYEE_EDIT`. Employee ID is read-only after creation.
- Hire Date is required. Separation Date is optional and must be the same date as or later than Hire Date when supplied. Changing Separation Date does not change Employee status.
- Employee status changes through a separate lifecycle action and remains distinct from `sep_date`. A deactivation should not physically delete Employee or related Job History rows. The mapping from `EMPLOYEE_DELETE` remains unconfirmed.
- Profile summary shows only fields supported by `EMPLOYEE`. The profile read mapping is unresolved because the rights catalogue does not define Employee View. Treat the complete profile as an illustrative layout until read access is approved.
- Employee status and latest stamp may be presented in an authorized administrative view; never infer authorization solely from an Admin label.

## Job Timeline

- The Employee Profile's Job History section embeds the reusable timeline component.
- Check effective `JOBHISTORY_VIEW` before loading or rendering any history details. With no effective right, show the restricted state with no dates, titles, departments, salary, row status, or stamp values.
- When authorized, show `effective_date`, Job title, and Department, newest first. The sort key is `effective_date`, not `stamp`.
- Regular Users see active Job History rows only. Admins and Superadmins may see inactive rows and history status/stamp details when authorized. Employee status and Job History row status remain separate.
- Show the empty state when the Employee has no visible Job History rows. Do not show a fabricated salary column or timeline actions.

## Confirmation and feedback

The state sheets show create/update success feedback and logical-deactivation confirmation. Success text is conditional on a successful real submission; the static mockup itself makes no change. A future application should announce success and errors to assistive technology (for example, `role="status"` for success and `role="alert"` for an error summary if one is adopted). Confirmation should retain focus within the dialog and return focus to its trigger after dismissal. The exact modal keyboard pattern should follow the application component convention.
