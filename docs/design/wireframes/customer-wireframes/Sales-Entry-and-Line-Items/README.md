# S4-UIX-01 — Sales Entry and Line Items

This package contains static, editable HTML and CSS wireframes for Sprint 4 sales entry and line-item management. It is a design reference only: the controls do not save data, call an API, or implement authorization.

## Preview

Open [`wireframes/sales-entry.html`](wireframes/sales-entry.html) in a modern browser. No build step, network access, external assets, or JavaScript is required. Use the numbered links in the top bar or screen index to focus one of the eleven screens.

## Screens

1. New Sale — initial state
2. New Sale — customer and header selected
3. Add Sale Line Item
4. Sale with one line item
5. Sale with multiple line items
6. Edit Sale Line Item
7. Remove Sale Line Item — unresolved operation
8. No Applicable Price
9. Validation and Error States
10. Permission-Restricted States
11. Unresolved Sales and Pricing Scenarios

## Package contents

- [`wireframes/sales-entry.html`](wireframes/sales-entry.html) — navigable screen states in one standalone prototype.
- [`wireframes/sales-entry.css`](wireframes/sales-entry.css) — separate component and responsive styles that follow neighboring Hope, Inc. wireframe conventions.
- [`annotations/`](annotations/) — sales-header, line-item, pricing, and permission notes.
- [`handoff/S4-UIX-01-Developer-Handoff.md`](handoff/S4-UIX-01-Developer-Handoff.md) — screen, field, calculation, permission, and responsive specifications.
- [`handoff/unresolved-sales-requirements.md`](handoff/unresolved-sales-requirements.md) — decisions requiring developer or project-owner confirmation.
- [`screenshots/`](screenshots/) — screenshots captured from the rendered HTML prototype in Firefox Headless.
- [`exports/S4-UIX-01-Wireframes.pdf`](exports/S4-UIX-01-Wireframes.pdf) — consolidated A3 landscape PDF with a cover and all eleven rendered desktop screens. Responsive PNG captures are in their separate folders.

## Data and rule notes

The examples use records found in `db/migrations/002_hope_sample_data.sql`. The no-price example uses Active product P-005 and sale date 2026-10-04, one day before its first seeded Active price becomes effective. It shows no applicable unit price or line amount and does not substitute another price. Monetary values follow the dollar-sign convention used in neighboring Product and Price History wireframes; the Sales schema has no currency field.

The design follows the brief's active-only Price History rule and the active-price verification query. There is an implementation discrepancy: migration 026's `get_product_price_as_of` helper does not filter `PRICEHIST.status`. The design does not use an inactive price; align the implementation query before development.

The Student Guide was not available in the repository or the requested output directory. The sample-data migration says its records were transcribed from the October 2026 Student Guide, but that does not replace the guide as a requirements reference. Sprint 4 GitHub task issues were reviewed as unapproved task references; open issue wording is not treated as design approval.

## Responsive screenshots

Desktop captures show all eleven screens. Tablet and mobile captures show the header, product-entry, one-line, multi-line, and validation states. At tablet width the line table has a horizontal-scroll cue; on mobile it becomes a set of labeled product cards. See [`screenshots/README.md`](screenshots/README.md) for viewport sizes and the screenshot register.

## References reviewed

- `docs/design/wireframes/customer-wireframes/Wireframe_CustomerScreen/` — customer wireframes and selection/status conventions.
- `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/` — product and Price History wireframes, screen specification, and handoff style.
- `docs/design/system/` — approved visual tokens and conventions.
- `docs/design/wireframes/customer-wireframes/Wireframe_HiFi-Mockup(sprint3)/documentation/` — existing developer-handoff and permission conventions.
- `db/migrations/001_hope_base_structure.sql` and `002_hope_sample_data.sql` — schema and sample records.
- `db/migrations/026_product_price_as_of.sql` — shared price-as-of helper behavior.
- `db/seeds/030_rights_catalogue.sql` — Sales and Sales Detail rights.
- `db/verification/hope_source_differences.md` and `hope_verification.sql` — verification notes and active-price lookup / sales-total rules.
- Sprint 4 issues #154, #155, #160, and #140 — read as task references; proposals are not assumed approved.

No production application code, database object, permission, GitHub issue, or remote project resource was changed.
