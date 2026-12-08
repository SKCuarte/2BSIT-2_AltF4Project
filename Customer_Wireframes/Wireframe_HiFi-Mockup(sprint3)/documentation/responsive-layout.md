# Responsive Layout Notes

The layout follows the existing Hope, Inc. shell and the breakpoint conventions in the S3-UIX-03 timeline stylesheet. The deliverable contains desktop, tablet, and mobile PNG captures in `screenshots/`.

## Viewport behavior

| Range | Layout behavior |
| --- | --- |
| Desktop, above 940 px | Full dark HR sidebar, top bar, two-column Employee Profile, two-column form grid, full data tables, and inline row actions. Content remains within a readable maximum width. |
| Tablet, 561–940 px | Sidebar is replaced by a compact top bar. Main content uses reduced side padding. Forms remain two columns where space permits; the Employee Profile stacks summary before Job History. |
| Mobile, up to 560 px | Compact top bar and single-column content. Forms stack every field. Profile details become one column. Timeline entries use narrower padding and wrap labels. Primary actions remain full-size and visible. |
| Narrow list view, up to 700 px | Tables convert into labelled row cards. Each field label remains visible, action buttons wrap, and pagination moves below the rows. This avoids unreadable compressed columns or horizontal scrolling for core fields. |

The 940 px transition preserves the established HR layout choice from S3-UIX-03. The 560 px phone transition follows the existing stylesheet. The 700 px table change is based on the point where all HR columns no longer fit legibly.

## Module-specific behavior

- **Department and Job lists:** desktop/tablet retain full columns and status colors. Mobile cards show ID, name/title, status when authorized, stamp when authorized, and actions as stacked field/value pairs. User examples omit administrative columns at all sizes.
- **Forms:** two equal columns on desktop, stacked fields at phone width. Labels and error text stay above/below their own controls. Footer actions wrap to full-width buttons on mobile. Confirmation dialogs are constrained to the viewport and retain visible Cancel and confirm actions.
- **Employee list:** name, hire date, separation date, and any authorized metadata remain distinguishable in mobile row cards. Search fields can wrap to full width.
- **Employee Profile:** summary is placed before Job History at tablet and mobile widths. Basic information is kept as a single-column definition list on phone screens. Status remains beside the relevant Employee section and is not confused with the Separation Date.
- **Job Timeline:** timeline marker/rail stays left of each entry. Effective date, title, and department wrap within the card. Admin status/stamp details use a separate metadata row and may wrap. Salary is never inserted into the compact view.
- **Navigation:** the full HR sidebar is removed at narrower widths; the visible top-bar menu marker represents the responsive navigation affordance. A production app should use its established accessible menu behavior.

## Screenshot set

PNG captures include desktop/tablet/mobile lists and representative forms, Employee Profile, and Job Timeline views. Screenshot dimensions are recorded in the final delivery report. Each image is generated from the corresponding local HTML page in Firefox headless, using the stated viewport size.
