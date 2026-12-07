# Department interaction states

## Navigation and flow

Human Resources → Department opens the list. Search filters by ID and department name. Create and Edit open the corresponding form states. Cancel returns to the list without saving. Save shows inline validation when invalid and success feedback when valid.

List → Deactivate → confirmation → set status to Inactive → Admin/Superadmin list shows the resulting Inactive badge and latest action stamp. This is logical deactivation only: the row stays in storage and related assignments or Job History references are retained.

Inactive row → Restore is intentionally gated. The mock confirmation and Active result are concept states for review only. Do not enable until project team confirms a Restore authorization mapping and stamp format.

## Numbered transition map

1. Open list: state 01 (regular User, Active only), state 02 (Admin with explicit grants), or state 19 (Superadmin with inherited catalogue rights).
2. Search: state 03 shows matching visible records; state 05 shows no match; state 04 covers a truly empty Active set.
3. Create: state 06 → state 07 for missing required ID or state 08 for invalid values → state 09 after valid Save. Cancel returns to the list.
4. Edit: state 10 → state 11 after Save Changes. Cancel returns without saving.
5. Deactivate: state 02 → state 12 confirmation → state 13 with the record shown Inactive. The latest stamp example is illustrative only.
6. Restore: state 14 shows the gated action → state 15 confirmation concept → state 16 shows the record Active after a hypothetical authorized restore. Do not wire this flow until the mapping is resolved.
7. Missing right: state 17 shows the restricted action treatment. State 18 documents the narrow layout.

## State coverage

Default active list, administrator list, search matches, empty list, no matches, create/edit forms, required/invalid/success feedback, deactivate confirmation/result, inactive visibility, gated restore, restricted action, and narrow viewport are included. Every transition is numbered in the state filenames and listed in the PDF.

## Data behavior

- Department ID: required, unique primary key, varchar(5); UI length is at most 5 and no input pattern is invented.
- Department Name: nullable varchar(20) in the current schema. Wireframe marks it optional pending product confirmation.
- Status values: Active and Inactive. New records start Active; edit form does not directly change lifecycle status.
- Stamp stores the latest action summary; list examples are sample data only.
- Deactivation changes status and retains the row. No physical deletion or automatic cascade is implied.
