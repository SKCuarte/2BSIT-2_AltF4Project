# Field Specifications and Validation Feedback

The field definitions below follow `db/migrations/001_hope_base_structure.sql`. Length limits and enumerated values reflect the schema. No additional business validation is invented. The Employee ID, hire date, and Department/Job IDs are required by database constraints. The name/title and personal fields that allow NULL remain optional pending any confirmed Student Guide or API rule.

## Department form

| Label | Database field | Input | Required | Format and constraints | Error feedback |
| --- | --- | --- | --- | --- | --- |
| Department ID | `DEPARTMENT.department_id` | Text | Yes | Primary key; at most 5 characters (`VARCHAR(5)`). No prefix or character pattern is defined. | “Department ID is required.”; for excess length, “Department ID must be 5 characters or fewer.”; duplicate key: “This Department ID is already in use.” |
| Department name | `DEPARTMENT.department_name` | Text | No | Nullable `VARCHAR(20)`; at most 20 characters when supplied. | For excess length, “Department name must be 20 characters or fewer.” |
| Status | `DEPARTMENT.status` | Display-only badge | Defaulted | New records default to `Active`; allowed values are `Active` and `Inactive`. Not edited on the ordinary form. | Lifecycle actions use a separate confirmation. |
| Latest action stamp | `DEPARTMENT.stamp` | System metadata | System maintained | Required `VARCHAR(80)` latest-action summary. Not a form field and not a business date. | No user input validation. |

## Job form

| Label | Database field | Input | Required | Format and constraints | Error feedback |
| --- | --- | --- | --- | --- | --- |
| Job ID | `JOB.job_id` | Text | Yes | Primary key; at most 5 characters (`VARCHAR(5)`). No prefix or character pattern is defined. | “Job ID is required.”; for excess length, “Job ID must be 5 characters or fewer.”; duplicate key: “This Job ID is already in use.” |
| Job title | `JOB.job_title` | Text | No | Nullable `VARCHAR(20)`; at most 20 characters when supplied. | For excess length, “Job title must be 20 characters or fewer.” |
| Status | `JOB.status` | Display-only badge | Defaulted | New records default to `Active`; allowed values are `Active` and `Inactive`. Not edited on the ordinary form. | Lifecycle actions use a separate confirmation. |
| Latest action stamp | `JOB.stamp` | System metadata | System maintained | Required `VARCHAR(80)` latest-action summary. Not a form field and not a business date. | No user input validation. |

## Employee form

| Label | Database field | Input | Required | Format and constraints | Error feedback |
| --- | --- | --- | --- | --- | --- |
| Employee ID | `EMPLOYEE.employee_id` | Text | Yes | Primary key; at most 5 characters (`VARCHAR(5)`). No prefix or character pattern is defined. | “Employee ID is required.”; for excess length, “Employee ID must be 5 characters or fewer.”; duplicate key: “This Employee ID is already in use.” |
| First name | `EMPLOYEE.first_name` | Text | No | Nullable `VARCHAR(15)`; at most 15 characters when supplied. | “First name must be 15 characters or fewer.” |
| Last name | `EMPLOYEE.last_name` | Text | No | Nullable `VARCHAR(15)`; at most 15 characters when supplied. | “Last name must be 15 characters or fewer.” |
| Gender | `EMPLOYEE.gender` | Select | No | Nullable `CHAR(1)`; only `M` or `F` are accepted by the schema. Display labels are “Male (M)” and “Female (F)”. | “Choose a supported gender value.” |
| Birth date | `EMPLOYEE.birth_date` | Native date | No | Nullable calendar date. No age, past-date, or future-date rule is specified in the reviewed schema. | Use the browser date control's invalid-date feedback if applicable; do not add an unsupported age rule. |
| Hire date | `EMPLOYEE.hire_date` | Native date | Yes | Required calendar date (`DATE NOT NULL`). | “Hire date is required.” |
| Separation date | `EMPLOYEE.sep_date` | Native date | No | Nullable calendar date; if supplied it must be on or after Hire Date. | “Separation date must be on or after the hire date.” |
| Status | `EMPLOYEE.status` | Display-only badge / separately authorized lifecycle action | Defaulted | New records default to `Active`; allowed values are `Active` and `Inactive`. Distinct from `sep_date`. | Do not derive one field from the other. |
| Latest action stamp | `EMPLOYEE.stamp` | System metadata | System maintained | Required `VARCHAR(80)` latest-action summary. Not a form field and not a business date. | No user input validation. |

## Job History fields in the timeline

| Visible label | Database source | Display rule |
| --- | --- | --- |
| Effective date | `JOBHISTORY.effective_date` | Required date and the timeline ordering field. Show newest first. Never substitute `stamp`. |
| Job title | `JOB.job_title` through `JOBHISTORY.job_id` | Show the associated title. |
| Department | `DEPARTMENT.department_name` through `JOBHISTORY.department_id` | Show the associated department; nullable department reference/name should be handled according to approved data conventions. |
| Job History status | `JOBHISTORY.status` | May be shown only in an authorized Admin/Superadmin view. It is separate from Employee status. |
| Job History stamp | `JOBHISTORY.stamp` | May be shown only in an authorized administrative view; metadata, not effective date. |
| Salary | `JOBHISTORY.salary` | Not included in this timeline. `JOBHISTORY_VIEW` gates history details, including salary access; the mockup does not display a salary value. |

## Error placement and state feedback

- Show the error directly below the affected field. Use a red border, `aria-invalid="true"`, and an associated message via `aria-describedby`. Keep the normal field label visible.
- Required fields have a visible asterisk and the form introduction explains the marker. In production, also set the native/programmatic required state.
- When the Hire Date/Separation Date pair is invalid, mark Separation Date as invalid and show the date-order message beneath it. Do not silently clear or change either date.
- A successful create should return to the list and display “Employee created successfully.” A successful update should return to the list and display “Employee updated successfully.” Both messages are static examples, not completed operations.
- Deactivation confirmation text must say that the row becomes Inactive and remains stored. It must not say “permanently delete.”
- Do not add validation for required names, gender when blank, future hire dates, age, or a required separation date unless the project owner supplies that rule.

## Form navigation

Create and Edit open from the relevant module list after checking the matching existing right. Cancel returns to that list without saving. IDs remain immutable during edit. The reviewed wireframes do not specify an unsaved-changes prompt; confirm that policy before implementation.
