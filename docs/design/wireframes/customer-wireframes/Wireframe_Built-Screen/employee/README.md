# S3-UIX-02 — Employee Management and Profile Wireframes

**Issue:** [#164](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/164)
**Related:** [S3-UIX-01 — Department and Job](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/163) · [S3-UIX-03 — Job timeline](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/165)
**Status:** Repository wireframes and PDF exports are ready for review. The requested native Figma design is blocked and is not complete.

## Start here

1. Open the [consolidated 20-page PDF](../pdf/S3-UIX-02-Employee-Wireframes.pdf).
2. Use the [contact sheet](../screenshots/employee/00-employee-contact-sheet.png) to find individual states.
3. Read the [permission and interaction page](../screenshots/employee/e18-permission-annotations.png) before interpreting actions or profile visibility.
4. Review the generated [HTML screen sources](../src/mockups/) and [screen generator](../src/mockups/generate_employee.py).

## Files

| Deliverable | Location |
| --- | --- |
| Consolidated deck: cover, index, and E01–E18 | [`pdf/S3-UIX-02-Employee-Wireframes.pdf`](../pdf/S3-UIX-02-Employee-Wireframes.pdf) |
| Employee list, search/filter, create/edit, inactive/status states | [`pdf/S3-UIX-02-Employee-Management.pdf`](../pdf/S3-UIX-02-Employee-Management.pdf) |
| Profile and restricted Job History states | [`pdf/S3-UIX-02-Employee-Profile.pdf`](../pdf/S3-UIX-02-Employee-Profile.pdf) |
| Permission and interaction annotations | [`pdf/S3-UIX-02-Permissions-and-Interactions.pdf`](../pdf/S3-UIX-02-Permissions-and-Interactions.pdf) |
| Individual PNG exports and contact sheet | [`screenshots/employee/`](../screenshots/employee/) |
| Static HTML boards and Hope ERP styling | [`src/mockups/`](../src/mockups/) |
| Render and PDF build script | [`src/mockups/build_employee_artifacts.sh`](../src/mockups/build_employee_artifacts.sh) |

The consolidated package has 20 pages: a cover, an index, and 18 screen states. Each screen export is 1440 × 900 px. The management PDF contains the cover/index and E01–E15; the profile PDF contains E16–E17; the permissions PDF contains E18.

## Editable Figma file and sharing status

[Hope, Inc — S3-UIX-02 Employee Wireframes](https://www.figma.com/design/H0uRQHQv69GRn9dvJVLSpN)

This link points to a **blank draft**, not the completed editable design. The connected Figma account created the file, then Figma rejected design-system search and authoring calls because the Starter plan tool-call limit had been reached. The available Figma tools also do not provide file-sharing controls. The file has not been populated, exported, or shared with the repository team. The repository HTML/PNG/PDF package is the reviewable artifact; the Figma deliverable remains blocked.

## Screen route

| ID | Screen/state |
| --- | --- |
| E01 | Default Employee list; regular-user active-only target state |
| E02 | Search result by Employee name |
| E03 | Filtered active list with administrative status filter |
| E04 | No matching records |
| E05 | Empty Employee list |
| E06–E09 | Create form, restricted action, required-field errors, success feedback |
| E10–E13 | Edit form, restricted action, invalid date range, success feedback |
| E14 | Inactive Employee list with status and latest stamp |
| E15 | Deactivation confirmation using `EMPLOYEE_DELETE` |
| E16 | Employee profile with a reserved Job History area |
| E17 | Employee profile with Job History and salary unavailable without `JOBHISTORY_VIEW` |
| E18 | Role visibility, right mapping, search/filter rationale, and unresolved decisions |

## Search and filters

- Search matches Employee ID, first name, or last name. The database has those fields; the exact Student Guide query behavior is not specified in any checked-in guide. This follows the existing Customer ID/name search convention and is marked for confirmation before implementation.
- Search by ID or name and the Admin/Superadmin status filter follow the S3-UIX-01 Department/Job interaction notes. Status options are Active (default), All statuses, and Inactive. Regular-user views remain active-only and do not expose a status filter.
- No gender, hire-date, or separation-date filter is added: no reviewed task reference requires one.

## Field and status rules

The forms follow [`001_hope_base_structure.sql`](../../../../../../db/migrations/001_hope_base_structure.sql):

| Field | Wireframe treatment | Current schema |
| --- | --- | --- |
| Employee ID | Required; editable on create, read-only on edit | `VARCHAR(5)` primary key |
| First Name / Last Name | Present; not marked required | `VARCHAR(15)`, nullable |
| Gender | Optional selection: Male (`M`) / Female (`F`) | `CHAR(1)`, check permits `M` or `F` |
| Birth Date | Optional date input | Nullable `DATE` |
| Hire Date | Required date input | `DATE NOT NULL` |
| Separation Date (`sep_date`) | Optional date input; error when before Hire Date | Nullable `DATE`; check requires `sep_date >= hire_date` |
| Record Status | Separate system state; Active default on create | `Active` / `Inactive`, default `Active` |
| Stamp | System-maintained latest action summary; not an editable form field | `VARCHAR(80) NOT NULL` |

The current schema does not mark first name, last name, gender, or birth date as required. Required markers therefore appear only on Employee ID and Hire Date. Confirm if the Student Guide or developer API imposes stricter validation.

Separation Date represents when the employee left the company. Record Status represents whether the Employee row is active or logically deactivated. Entering `sep_date` does not change status. Deactivation changes status and retains the Employee row and related Job History; it is not a physical delete.

Seeded Employee E-004 has both `sep_date = 2025-12-31` and `status = Inactive`. The sample demonstrates that both values exist, but does not define a causal rule. The wireframe keeps them separate. The sample `DELETED ...` stamp is shown as stored text and is not evidence of physical deletion.

## Permissions and visibility

The canonical catalogue in [`030_rights_catalogue.sql`](../../../../../../db/seeds/030_rights_catalogue.sql) and [`003_user_management.sql`](../../../../../../db/migrations/003_user_management.sql) defines:

- `EMPLOYEE_ADD` — Create Employee
- `EMPLOYEE_EDIT` — Edit Employee
- `EMPLOYEE_DELETE` — Deactivate an active Employee to Inactive
- `JOBHISTORY_VIEW` — View Job History, including salary details

Employee actions are shown only in scenarios where the matching right is assigned. Salary never appears in the unrestricted profile. The Job History section remains present, but its details are unavailable without `JOBHISTORY_VIEW`.

The S3-UIX-01/#163 and S3-UIX-03/#165 issue requirements restate the Student Guide visibility convention: regular Users see active records/history only; Admins and Superadmins may see inactive records and status/stamp details when authorized. S1-TST-04 describes the expected rights matrix (Superadmin receives catalog rights implicitly; Admin and User are assignment-controlled), but explicitly says the HR screens and APIs were absent and that matrix execution was not run.

## Unresolved decisions and source mismatches

1. **Employee View:** no `EMPLOYEE_VIEW` right exists in the rights catalogue, and the current application has no Employee route/API that implements a read policy. The list and profile are target layouts; their read access must be decided before application implementation. Do not infer view access from Add/Edit/Delete.
2. **Restore:** no Employee Restore right or verified authorization mapping exists. The inactive list shows only a disabled Restore affordance, matching S3-UIX-01's gated-action pattern; no confirmation or status-change flow is designed. Do not infer restore permission from `EMPLOYEE_DELETE`. If approved later, restoration must change status while retaining the record and history.
3. **Student Guide source:** no Student Guide file is checked into this repository. Migration 002 says its seed data was transcribed from the October 2026 Student Guide; Issues #163 and #165 restate the relevant inactive/status/stamp conventions. Exact Employee search/filter requirements could not be verified from the source guide.
4. **Hi-fi HR preview mismatch:** `docs/design/mockups/s1-uix-04/High Fidelty Wireframe.pdf` and `docs/design/prototypes/s1-uix-03/script.js` use illustrative employees Alex Rivera, Grace Lim, and Marco Reyes; show Position/Department and an `On leave` status. The database’s Employee sample data is E-001–E-004; `EMPLOYEE` has no Position/Department columns and status only permits Active/Inactive. Position/Department/salary belong to `JOBHISTORY`, so they are not added to the Employee form/list.
5. **S3-UIX-01 artifacts:** the S3-UIX-01 Department and Job packages appeared as separate untracked files in the shared working tree during this task, after the initial branch check. Their READMEs, interaction notes, permissions, contact sheet, and representative screens were reviewed. This Employee package mirrors their nested HR navigation, ID/name search, Admin status/stamp visibility, explicit Admin grant examples, and disabled Restore treatment. Restore remains disabled here; the Department/Job restore confirmation/result concepts are not copied because Employee Restore has no mapped right. The separate S3-UIX-01 files are not included in this PR.
6. **Figma:** the file is a blank draft and has not been shared; see the status above. The repository exports are complete, but this issue is not fully done until the native Figma design is authored/shared and the PR is reviewed and merged.

## S3-UIX-03 boundary

E16 reserves a clearly named **Job History** area and states its `JOBHISTORY_VIEW` gate. E17 shows the unavailable state without exposing assignments or salary. This package does not design timeline entries, ordering, empty history, or timeline interactions; those belong to S3-UIX-03.

## Rebuild repository exports

From `docs/design/wireframes/customer-wireframes/Wireframe_Built-Screen/`:

```bash
bash src/mockups/build_employee_artifacts.sh
```

This regenerates the HTML boards, per-screen PNGs, contact sheet, and PDFs. It uses Python 3, headless Firefox, and ImageMagick with PDF output enabled.
