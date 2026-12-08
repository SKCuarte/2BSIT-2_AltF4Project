# Screen Index and Traceability

The machine-readable index [screen-index.csv](screen-index.csv) maps every rendered asset to a unique screen ID, originating UIX package, state, viewport, and source HTML path. The source mockups preserve the original screen numbers in their visible captions.

## Screen IDs

| Prefix | Source package | Screen coverage |
|---|---|---|
| `SE-01`–`SE-11` | S4-UIX-01 | New Sale, header selected, add line, one/multiple lines, edit, remove, no applicable price, validation, permission-restricted, unresolved scenarios |
| `PM-01`–`PM-11` | S4-UIX-02 | Payment overview, customer balance list/detail, initial/selected payment entry, validation, payment history, transaction breakdown, customer summary, payment states, unresolved scenarios |
| `RP-01`–`RP-07` | S4-UIX-03 | Product Master List, Active Employees, All Employees, Employee Job History, Top Customers, Top Products, Top Sales |
| `AU-01`–`AU-04` | S4-UIX-03 | Eligible Superadmin, Admin denied, Regular User denied, ineligible Superadmin |

Each report has a results and empty desktop state. The six reports with a single report right also have a denied state. Employee Job History has separate report-only and no-report access states because it uses two independent rights. Responsive captures include all seven report screens and the eligible Audit Viewer. Sales and Payment responsive captures cover representative form, table, validation, and balance states; every source screen remains responsive through its module CSS.

## Viewports

- Desktop: 1440 × 900
- Tablet: 768 × 1024
- Mobile: 390 × 844

## Traceability rule

Unresolved decisions are listed in [ambiguity-register.md](ambiguity-register.md). The source UIX annotations are copied to the matching module folder. No source proposal is upgraded to approved behavior by this index.
