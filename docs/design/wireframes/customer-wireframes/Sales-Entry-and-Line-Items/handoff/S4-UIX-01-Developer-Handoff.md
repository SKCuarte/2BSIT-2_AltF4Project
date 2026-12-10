# S4-UIX-01 — Developer Handoff

## Purpose and scope

This package is a static design reference for Sales Entry and Sales Line Items. The HTML and CSS are separate from production application code and contain no transaction logic or persistence. Buttons and selectors illustrate states; they do not execute them.

The sale header and its details are shown as related but distinct records. `SALES` identifies the transaction, customer, date, and employee. `SALESDETAIL` associates each product and quantity with the sale. The composite key `(sale_id, product_id)` permits one row for each product in a sale.

## Reference review and limits

The review covered the Student Guide references in checked-in sample-data notes, Sprint 4 Sales and Sales Detail task issues, Customer and Product/Price History wireframes, the Hope design system, database migrations and seeds, permission catalogue, and database verification/source-difference documents. The actual Student Guide was not available in the repository or output directory, so issue descriptions and sample-data comments were not treated as approved replacements. Open developer task issues are reference material, not design approval.

Reviewed local references include:

- `docs/design/wireframes/customer-wireframes/Wireframe_CustomerScreen/`
- `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/`
- `docs/design/wireframes/customer-wireframes/Wireframe_HiFi-Mockup(sprint3)/documentation/`
- `docs/design/system/`
- `db/migrations/001_hope_base_structure.sql`, `002_hope_sample_data.sql`, and `026_product_price_as_of.sql`
- `db/seeds/030_rights_catalogue.sql`
- `db/verification/hope_source_differences.md` and `db/verification/hope_verification.sql`
- Sprint 4 task issues #154, #155, #160, and #140

Migration 026's shared as-of helper does not filter `PRICEHIST.status`, while the active-only lookup in `hope_verification.sql` does. The screens follow the brief and verification query: only Active price rows qualify. Resolve the helper discrepancy before implementation.

## Screen specifications

All validation copy is illustrative unless it reflects a stated schema constraint. Requiredness, status eligibility, and actions marked unresolved need project-owner confirmation.

| Screen | Purpose and components | Editable / read-only | Actions and permissions | Empty, error, or confirmation behavior |
| --- | --- | --- | --- | --- |
| 01 — New Sale: Initial State | Four-field sale header, empty line-item area, derived total, footer actions. | Date/customer/employee are presented as inputs; ID and total are read-only. | Cancel; Save Sale `SALES_ADD`; Add Product `SALESDETAIL_ADD`; line values under `SALESDETAIL_VIEW`. | Empty list says no products are added. Empty-sale save and order of header/line entry are unresolved; disabled save is illustrative, not a rule. |
| 02 — Header Completed | Selected customer, employee, date, empty line area. | Header inputs are shown selected; ID and total read-only. | Add Product `SALESDETAIL_ADD`; Save Sale `SALES_ADD`; viewing details `SALESDETAIL_VIEW`. | Example uses Active records; requiredness, selector flow, and eligibility are unresolved. |
| 03 — Add Sale Line Item | Product selector, product identity/unit, quantity, applicable price, line amount, date-price explanation. | Product and quantity are inputs; unit, price, line amount are read-only. | Add/cancel; add requires `SALESDETAIL_ADD`. | Price is as of the sale date. No-price behavior is shown separately in Screen 08. Duplicate-selection response is unresolved. |
| 04 — Sale with One Line Item | Existing header plus one sample product row, actions, line amount, total. | Values are displayed; derived price and amounts are read-only. | Edit `SALESDETAIL_EDIT`; Remove `SALESDETAIL_DELETE`; add `SALESDETAIL_ADD`; view values `SALESDETAIL_VIEW`. | One active sample line produces the displayed total. |
| 05 — Sale with Multiple Line Items | Existing header and two different sample products, units, quantities, date prices, amounts, total. | Detail values are display-only in this view; price and amounts are derived. | Row edit/remove/add rights as above. | Distinct products illustrate the composite key; duplicate handling remains unresolved. Mobile uses cards. |
| 06 — Edit Sale Line Item | Selected product, current/new quantity, applicable price, recalculated line amount and sale total. | Quantity is editable; product identity, applicable price, amounts are read-only in the illustration. | Save/cancel requires `SALESDETAIL_EDIT`. | Quantity change updates the illustrated amount and total. Changing the sale date or product during edit remains unresolved. |
| 07 — Remove Sale Line Item | Confirmation view for a selected existing line with its quantity and amount. | Current detail values are read-only. | Confirmation action would require `SALESDETAIL_DELETE`; no database operation is shown. | Marked **REQUIRES CONFIRMATION**. The button is disabled. Physical delete, status change, restore, and unsaved-row behavior are not selected. |
| 08 — No Applicable Price | Selected product P-005, sale date before its first seeded Active price, warning, unavailable price/amount. | Product and quantity displayed; applicable price and amount unavailable/read-only. | Cancel; line action is pending confirmation. Detail add right `SALESDETAIL_ADD`. | No current, future, inactive, or zero fallback is shown. Next action and save blocking are unresolved. |
| 09 — Validation and Error States | Examples for header, product, quantity, duplicate, price, availability, and save validation. | Illustrative invalid inputs are shown inline. | Relevant actions retain `SALES_ADD` / `SALESDETAIL_ADD`; no save action is executed. | Copy is illustrative. Empty/zero/negative quantity violate the stated constraint; other requiredness and response policies need confirmation. |
| 10 — Permission-Restricted States | Restricted examples and a mapping table for seven existing Sales and Sales Detail rights. | Not an interactive account simulation. | Maps each action to its own existing right. | Hide controls when not authorized and enforce each right on the server. Sales header read access is unresolved because there is no `SALES_VIEW`. |
| 11 — Unresolved Sales and Pricing Scenarios | Cards for duplicate selection, no price, empty sale, date changes, price-history changes, removal, inactive rows, helper discrepancy, edit product, ID generation, and customer flow. | Review-only scenarios. | See Screen 10 for permission mapping. | Every undecided behavior has a visible **REQUIRES CONFIRMATION** or implementation-dependency label. |

## Field specification

| Field | Source | Input or output | Specification |
| --- | --- | --- | --- |
| Sale ID | `SALES.sale_id`, `VARCHAR(8)`, primary key | Read-only | New-ID format, generation mechanism, and assignment timing are unresolved. Do not derive an ID client-side or treat seeded IDs as the generation rule. |
| Sale Date | `SALES.sale_date`, `DATE` | Editable | Used for the Price History as-of lookup. Whether it is mandatory at save and how post-entry changes affect lines are unresolved. |
| Customer | `SALES.customer_id` → `CUSTOMER.customer_id` | Selection | Show identifier and name. Selection search, requiredness, inactive eligibility, and unavailable-record behavior need confirmation. |
| Employee / Salesperson | `SALES.employee_id` → `EMPLOYEE.employee_id` | Selection | Show identifier and name. Whether required and which employee-selection rules apply need confirmation. |
| Product | `SALESDETAIL.product_id` → `PRODUCT.product_id` | Selection | Show product ID/name. Inactive-product eligibility needs confirmation. One row per product per sale follows the composite key. |
| Unit | `PRODUCT.unit`, `VARCHAR(10)` | Read-only | Display the existing product unit; no sales-detail unit field is added. |
| Quantity | `SALESDETAIL.quantity`, `NUMERIC(10,2)`, check `quantity > 0` | Editable | Must be greater than zero and fit the stored precision/scale. Do not impose extra quantity limits. |
| Applicable Unit Price | Derived from `PRICEHIST` by product and sale date | Read-only | Latest Active record with `effective_date <= sale_date`. Not entered by the user and not stored in `SALESDETAIL`. |
| Line Amount | Derived | Read-only | `Quantity × Applicable Unit Price`. Unavailable when no qualifying price exists. |
| Sale Total | Derived | Read-only | Sum of displayed applicable line amounts. No total column exists in `SALES`. |

Schema-backed metadata `SALES.status`, `SALES.stamp`, `SALESDETAIL.status`, and `SALESDETAIL.stamp` are not editable form inputs. The UI workflow for inactive sales/detail rows remains unresolved.

## Pricing and calculation behavior

For product `p` and sale date `d`, select the latest Active `PRICEHIST` row where `effective_date <= d`. A later effective date is ineligible. An inactive row is ineligible under the brief's rule. If none exists, report that there is no applicable price; do not substitute today's price, a future price, an inactive price, or zero.

`Line Amount = Quantity × Applicable Unit Price`

`Sale Total = Sum of all line amounts`

Changing quantity changes the conceptual line amount and total. Adding or removing a line changes the conceptual total. The design does not imply storage of either calculated amount. The schema has no unit-price snapshot in `SALESDETAIL`, so historical price retention/recalculation must be resolved separately.

## Interaction guidance

1. Start with the header and show the generated Sale ID as read-only, without inventing its format or generation timing.
2. Select customer and employee using controls consistent with neighboring wireframes. The examples show Active sample records; the selector flow and eligibility rules are open questions.
3. Use the chosen sale date for every applicable-price lookup. If that date changes after adding lines, do not assume a recalculation or confirmation policy until approved.
4. Select a product, show its unit, enter a quantity greater than zero, and display the derived unit price and line amount. Do not allow a manual price override.
5. Preserve the one-product-per-sale key constraint. The interface response to a repeated product is unresolved.
6. Recompute displayed derived amounts conceptually after a quantity change. Do not persist a line price or total unless an approved implementation requirement establishes where/how.
7. Show no applicable price as unavailable, with no fallback amount. The block/continue/save behavior remains unresolved.
8. Treat line removal and saved-record deletion/status changes as unresolved. Distinguish unsaved form removal from an operation on an existing row.
9. Hide each restricted action according to its own existing right, and require backend authorization. Header access and line-detail access are separate policy questions.

## Responsive behavior

- Desktop uses the established Hope sidebar, header, panels, form spacing, and table treatment.
- Tablet keeps the form readable and shows a horizontal-scroll cue for the line-item table.
- Mobile stacks header and entry fields, changes line rows to labeled cards, keeps unit price and line amount visible, and uses full-width dialog actions.
- The same visual hierarchy, warning text, and permission labels remain present at each size. Color is paired with text labels.

## Related notes

- [Sales header annotation](../annotations/sales-header.md)
- [Sales line item annotation](../annotations/sales-line-items.md)
- [Pricing rules](../annotations/pricing-rules.md)
- [Permissions](../annotations/permissions.md)
- [Unresolved sales requirements](unresolved-sales-requirements.md)
