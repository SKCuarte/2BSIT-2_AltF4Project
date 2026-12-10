# S3-UIX-03 — Job Timeline Component

**Project:** Hope, Inc. ERP System  
**Issue:** [#165 — Job Timeline Component Design](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/165)  
**Output:** `/home/blck/Documents/Hope, Inc/Sprint_3/S3-UIX-03/`

## Start here

Open [`wireframes/index.html`](wireframes/index.html) to browse the static states. The editable HTML pages and shared stylesheet are the primary deliverables. No JavaScript or backend behavior is included.

To regenerate the HTML pages and stylesheet after editing the page content in the generator, run:

```sh
python3 wireframes/build_pages.py
```

The HTML files can also be edited directly. Changes made only in generated HTML will be replaced if the generator is run again, so persistent content changes should also be made in the generator. The PNG screenshots and PDF are supporting review exports.

## Component design

Each timeline entry shows the job-history effective date, the job title from `JOB`, and the department name from `DEPARTMENT`. The effective date is the most prominent part of the entry; the job title follows, with department as supporting text. A vertical line and marker identify separate entries.

Entries appear **newest to oldest**, sorted by `JOBHISTORY.effective_date` descending. The component does not use `stamp` to order assignments. If two entries have the same effective date, the schema does not define which appears first; that ordering needs clarification before implementation. The timeline does not display salary.

The shared component uses semantic Hope, Inc. design tokens and the existing Employee Profile layout. Its cards stack into one column on smaller screens.

## Wireframe states

| Preview | Data and purpose |
| --- | --- |
| [`job-timeline.html`](wireframes/job-timeline.html) | Standalone component preview with the two seeded E-001 history records. Both show the same title and department. |
| [`employee-profile.html`](wireframes/employee-profile.html) | Integration into the available S3-UIX-02 E16 Employee Profile layout. |
| [`multiple-entries.html`](wireframes/multiple-entries.html) | Illustrative employee with three dates, titles, and departments from the seeded catalogues. This is not an actual employee history. |
| [`empty-state.html`](wireframes/empty-state.html) | Seeded Employee E-003 with no job-history records. |
| [`restricted-access.html`](wireframes/restricted-access.html) | Regular User state when `JOBHISTORY_VIEW` is unavailable. No history details are included. |
| [`regular-user-view.html`](wireframes/regular-user-view.html) | Seeded E-001 data in a Regular User view; active history records only. |
| [`admin-authorized-view.html`](wireframes/admin-authorized-view.html) | Authorized Admin/Superadmin example with active and inactive history rows, record status, and stamp. The history rows are illustrative because the seed data contains no inactive job-history record. |

The integration uses seeded E-001 values and extends only the reserved Job History area in E16. The Employee Profile package notes that Employee read authorization remains unresolved. That profile-level policy is outside this component design.

## Permissions and privacy

`JOBHISTORY_VIEW` gates all job-history details, including protected salary information. The restricted state explains the permission requirement but contains no date, title, department, salary value, record status, or stamp from job history. No hidden, blurred, tooltip, or expandable record content is present.

Regular Users see active job-history records only. Admins and Superadmins may see inactive rows and job-history status or stamp information when `JOBHISTORY_VIEW` is effective. The role label alone is not treated as an access override. Salary is omitted from all timeline states by default, including the authorized administrative example.

The Employee status is separate from an individual `JOBHISTORY.status`. In the administrative example, the employee is Active while one illustrative history row is Inactive. More detail is in [`documentation/permissions-and-visibility.md`](documentation/permissions-and-visibility.md).

No job-history add, edit, delete, or restore controls are included.

## Data and source review

The source of truth for the component's fields is `db/migrations/001_hope_base_structure.sql`; sample records are in `db/migrations/002_hope_sample_data.sql`; the canonical right is in `db/seeds/030_rights_catalogue.sql`. The seeded examples support two active E-001 records with the same job and department, and an E-003 employee with no history. No seeded employee demonstrates a progression across different job titles or departments, and no seeded history row is inactive. Those two visual scenarios are explicitly illustrative.

Reviewed conventions include `docs/design/prototypes/s1-uix-03/README.md` and its preview source, `docs/design/system/README.md` and `style.css`, the S3-UIX-02 Employee Profile source at `docs/design/wireframes/customer-wireframes/Wireframe_Built-Screen/src/mockups/e16-employee-profile.html`, its restricted state at `e17-profile-restricted-job-history.html`, the Employee wireframe README and shared styles, `docs/design/specifications/User-Management-Design.md`, and `docs/testing/S1/S1-TST-04-Permission-Matrix.md`. The legacy high-fidelity mockup uses different illustrative HR data; schema and seed data take precedence for this task.

The Student Guide itself is not checked into the repository. Migration 002 says its seed records were transcribed from the October 2026 Student Guide, but the source guide is unavailable for direct review. This package follows the visibility rules stated in Issue #165 and records that source limitation. S1-TST-04 describes the rights matrix as expected policy and notes that the HR screens and APIs were not available for live verification.

## Screenshots and PDF

Screenshots are in [`screenshots/`](screenshots/). The mobile screenshot is an additional responsive preview. The consolidated deck is [`exports/S3-UIX-03-Job-Timeline-Wireframes.pdf`](exports/S3-UIX-03-Job-Timeline-Wireframes.pdf), ordered as follows:

1. Standalone Job Timeline component.
2. Employee Profile integration.
3. Multiple-entry illustrative state.
4. Empty state.
5. Restricted-access state.
6. Regular User active-only view.
7. Authorized Admin/Superadmin view with inactive-record metadata.

## Open questions and limitations

- The Student Guide source is missing from the repository; only the relevant conventions stated in Issue #165 could be applied.
- The order of two job-history records with the same `effective_date` is unspecified. No tie-break rule is proposed.
- Seed data does not include a multi-role employee history or an inactive job-history row. Those examples are labeled illustrative.
- Employee Profile read authorization is unresolved in the S3-UIX-02 package. The integrated screen is a layout preview, not an access-policy decision.
- Permission and record visibility are represented as static wireframe states. No application authorization or database behavior is implemented here.
