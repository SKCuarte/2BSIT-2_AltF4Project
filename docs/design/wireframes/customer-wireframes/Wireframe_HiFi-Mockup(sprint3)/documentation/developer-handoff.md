# S3-UIX-04 Developer Handoff

## Purpose and status

This handoff describes the high-fidelity HTML/CSS reference screens for Sprint 3 Human Resources work. The mockups are static visual prototypes with sample data. They do not authenticate users, query or change records, enforce rights, validate submissions, or call an API. Buttons and form controls are illustrative unless they navigate to another local mockup page.

The issue descriptions for S3-UIX-01 (#163), S3-UIX-02 (#164), and S3-UIX-03 (#165) and their local wireframe packages are present. At the time of this handoff, those GitHub issues show **In review**, so the files were used as the user's specified design baseline; the upstream approval state is not independently confirmed.

## A. Screen inventory

| Module | HTML reference | Coverage |
| --- | --- | --- |
| Entry point | `mockups/index.html` | Local screen index and prototype notice. |
| Department | `mockups/department/department-list.html` | Admin example; Active and Inactive records, search/status controls, stamp, edit/deactivate actions. List/View policy is unresolved. |
| Department | `mockups/department/department-list-user.html` | Active-only User example; no status or stamp. List/View policy remains unresolved. |
| Department | `mockups/department/department-form.html` | Create form, required Department ID, optional name, default Active. |
| Department | `mockups/department/department-edit-form.html` | Edit form with read-only ID and separately displayed status. |
| Department | `mockups/department/department-states.html` | Empty list, no matches, field errors, success feedback, proposed deactivation confirmation, unresolved Restore state. |
| Job | `mockups/job/job-list.html` | Admin example; Active and Inactive records, search/status controls, stamp, edit/deactivate actions. List/View policy is unresolved. |
| Job | `mockups/job/job-list-user.html` | Active-only User example; no status or stamp. List/View policy remains unresolved. |
| Job | `mockups/job/job-form.html` | Create form, required Job ID, optional title, default Active. |
| Job | `mockups/job/job-edit-form.html` | Edit form with read-only ID and separately displayed status. |
| Job | `mockups/job/job-states.html` | Empty list, no matches, field errors, success feedback, proposed deactivation confirmation, unresolved Restore state. |
| Employee | `mockups/employee/employee-list.html` | Active-only Employee list, search by ID/name fields, hire and separation dates. Profile read policy flagged. |
| Employee | `mockups/employee/employee-inactive-list.html` | Authorized Admin/Superadmin visibility example with status/stamp; authorization remains subject to effective rights. |
| Employee | `mockups/employee/employee-form.html` | Create form with schema-supported Employee fields. |
| Employee | `mockups/employee/employee-edit-form.html` | Edit form with read-only Employee ID and separate status display. |
| Employee | `mockups/employee/employee-profile.html` | Employee profile hierarchy integrated with the multiple-entry Job Timeline. Uses seeded E-001 data. |
| Employee | `mockups/employee/employee-profile-restricted.html` | Employee read policy notice and Job History restriction without Employee-specific values. |
| Employee | `mockups/employee/employee-states.html` | Empty/no-match list, required fields, invalid separation date, create/update success, restricted history, deactivation confirmation, status/date distinction. |
| Job Timeline | `mockups/job-timeline/job-timeline.html` | Multiple active records, newest first by `effective_date`. |
| Job Timeline | `mockups/job-timeline/job-timeline-empty.html` | No visible history. |
| Job Timeline | `mockups/job-timeline/job-timeline-restricted.html` | No Job History values are rendered without `JOBHISTORY_VIEW`. |
| Job Timeline | `mockups/job-timeline/job-timeline-admin.html` | Illustrative inactive history row with status/stamp for an authorized Admin/Superadmin scenario. |

## B. Screen behavior

See [screen-behavior.md](screen-behavior.md) for the control-by-control navigation and static prototype behavior. In summary:

- The HR sidebar links among the local module list pages. Breadcrumbs and local Cancel/Back links navigate within the mockup package.
- Search, filters, sorting, pagination, save, deactivate, and confirmation buttons are visual examples. They do not run data operations. The UI must not be treated as a backend specification for query matching or server behavior where the docs flag an unresolved question.
- Create and Edit routes are shown only as illustrative access states. In a real application, hide or disable actions when the corresponding effective right is absent.
- Deactivation is a logical status change only if the project owner confirms the proposed mapping from the existing Delete right. The record and related references remain. No Restore action is enabled.
- Unsaved-change confirmation is not added because the approved wireframes do not define the policy. See unresolved questions.

## C. Field specifications and D. validation feedback

See [field-validation.md](field-validation.md) for the full field-to-column mapping, input types, required status, database limits, error copy, and success feedback. The key Employee constraint is `sep_date IS NULL OR sep_date >= hire_date`. Employee `status` and `sep_date` are separate concepts. The `stamp` field is system-maintained metadata, not a business date or editable field.

Validation errors should appear immediately below their field. Mark invalid controls with a red border and `aria-invalid="true"`; associate the message with the input using `aria-describedby`. Required fields use a visible asterisk and programmatic required indication. A form-level error summary is not shown in the baseline because the wireframes use inline messages.

## E. Responsive behavior

See [responsive-layout.md](responsive-layout.md). The shared design keeps the Hope, Inc. shell and token scale. At narrower viewports the sidebar gives way to a compact top bar, two-column forms stack, profile sections become a single column, and data rows become labeled cards instead of a compressed or unreadable table. Desktop, tablet, and mobile PNG captures are included in `screenshots/`.

## F. Shared component specifications

Shared styles are in `mockups/shared/components.css`; each module's `styles.css` imports that file. The common components are: navigation shell, page header and breadcrumb, primary/secondary/danger buttons, labelled form controls, inline field errors, panel/card, responsive table, Active/Inactive badge, alert/confirmation dialog, empty state, profile summary, and Job Timeline. Follow the repository's semantic tokens: `--bg`, `--surface`, `--soft`, `--text`, `--muted`, `--border`, `--accent`, `--danger`, success/warning pairs, typography, spacing, radii, focus ring, and control height.

## G. Permission mapping

See [permissions-and-visibility.md](permissions-and-visibility.md). Only rights found in `db/seeds/030_rights_catalogue.sql` are referenced. Admin and User action rights are assignment-controlled; Superadmin receives active catalogue rights implicitly according to the existing rights policy. Role membership does not otherwise substitute for an effective right.

## H. Record visibility and privacy

- Regular User examples show Active records only and omit administrative status/stamp metadata.
- Admin and Superadmin examples may show Inactive records and status/stamp metadata only when authorized.
- Department, Job, and Employee have no dedicated View or Restore right in the catalogue. Their list/profile read policy and restore authorization remain unresolved.
- The Student Guide source file was not found in the repository. Visibility expectations were taken from the prior Sprint 3 issue descriptions and wireframe notes.
- `EMPLOYEE.sep_date` records when the employee left the company; `EMPLOYEE.status` is the logical record state. Neither field derives automatically from the other in these designs.
- `JOBHISTORY_VIEW` gates every Job History detail, including salary. Restricted states contain no protected history values. Regular Users see active history only. Authorized Admins/Superadmins may see inactive history and its status/stamp details.
- Timeline date is `JOBHISTORY.effective_date`, ordered newest to oldest. The timeline includes job title and department and never uses `stamp` as chronology. Salary is omitted.

## I. Unresolved questions

1. Confirm the approval state for the S3-UIX-01, S3-UIX-02, and S3-UIX-03 source packages; their GitHub issues currently show In review.
2. Confirm the policy that allows a user to view Department, Job, and Employee lists and Employee profiles. No dedicated View rights exist.
3. Confirm whether `DEPARTMENT_DELETE`, `JOB_DELETE`, and `EMPLOYEE_DELETE` authorize logical deactivation. The approved wireframe notes call these proposed mappings.
4. Define an authorized Restore mapping and restoration stamp format before any Restore control is enabled. Delete does not imply Restore.
5. Confirm if Department name, Job title, and Employee optional fields should have stricter required rules in the Student Guide/API. The current schema permits NULL for those fields.
6. Confirm Employee list search matching behavior, including case sensitivity and prefix/substring matching. The source Student Guide is unavailable.
7. Define a stable tie-break rule for multiple Job History records with the same `effective_date`; the schema does not specify one.
8. Confirm Employee status/stamp visibility and Employee-profile read policy at the field/API level.
9. Confirm how unsaved form changes should be handled. No unsaved-changes dialog is specified by the reviewed wireframes.
10. Confirm pagination size, sort defaults, and filter semantics for production lists; shown controls are presentational.

## References reviewed

- `docs/design/prototypes/s1-uix-03/README.md` and existing UI preview.
- `docs/design/system/README.md`, `index.html`, and `style.css`.
- `docs/design/wireframes/customer-wireframes/Wireframe_Department-and-Job-screens/` and the S3-UIX-01 Department/Job PDFs, state notes, and rights notes.
- `docs/design/wireframes/customer-wireframes/Wireframe_Employee-and-profile-Screens/` and the S3-UIX-02 employee state package.
- `docs/design/wireframes/customer-wireframes/Wireframe_Built-Screen/` Employee wireframe source and screenshots.
- `/home/blck/Documents/Hope, Inc/Sprint_3/S3-UIX-03/` timeline pages, screenshots, and permission notes.
- `db/migrations/001_hope_base_structure.sql`, `db/migrations/002_hope_sample_data.sql`, `db/seeds/030_rights_catalogue.sql`, `docs/design/specifications/User-Management-Design.md`, and `docs/testing/S1/S1-TST-04-Permission-Matrix.md`.
- GitHub issue descriptions #163, #164, #165, and #166.
- No Student Guide file was found in the repository or the reviewed Sprint 3 reference directories.
