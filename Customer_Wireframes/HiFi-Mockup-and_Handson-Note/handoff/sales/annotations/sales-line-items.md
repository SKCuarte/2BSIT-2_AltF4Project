# Sales Line Item Annotation

## Fields and calculations

| UI label | Database source | Wireframe treatment |
| --- | --- | --- |
| Product | `SALESDETAIL.product_id` → `PRODUCT.product_id` | Show the ID and product name. Eligibility of inactive products for a new line is unresolved. |
| Unit | `PRODUCT.unit` — `VARCHAR(10)` | Read-only. Examples use seeded values `pcs`, `meter`, and `can`. |
| Quantity | `SALESDETAIL.quantity` — `NUMERIC(10,2)`, check `quantity > 0` | Editable. Illustrations show positive values with up to two fractional digits. Empty, zero, and negative values have inline feedback. No additional range limit is added. |
| Applicable Unit Price | Derived from `PRODUCT`, `PRICEHIST`, and sale date | Read-only. Use the latest qualifying Active price on or before the sale date. No unit-price field is defined in `SALESDETAIL`. |
| Line Amount | Derived | Read-only: `Quantity × Applicable Unit Price`. It is unavailable if there is no applicable price. |
| Sale Total | Derived | Read-only: sum of displayed line amounts. No total field is defined in `SALES`. |

`SALESDETAIL` has the composite primary key `(sale_id, product_id)`, so a product can have only one detail row per sale. The schema establishes that limit, but not the UI response to a repeated selection; that response remains unresolved.

## Sample pricing

Examples use data from migration 002. Screen 08 uses Active P-005 on 2026-10-04; its first seeded Active price is effective 2026-10-05. Screen 08 therefore shows no applicable unit price and no calculated amount. The later price is included only to explain the effective-date boundary and is not substituted.

The wireframe follows the task's active-only rule and the active-price verification query. Migration 026's `get_product_price_as_of` helper omits a `PRICEHIST.status` filter. This implementation discrepancy is a handoff dependency; the design never treats an inactive row as applicable.

## Interactions

- Add a line by selecting a product and entering a positive quantity. Show the product's unit, applicable price, and calculated line amount before the add action.
- Edit the quantity on an existing line. The applicable unit price and amounts remain visibly derived. Whether a user can replace the product while editing is unresolved.
- A duplicate cannot be stored as a second detail row. Whether the interface prevents selection, opens the existing row, or shows an error requires confirmation.
- Screen 07 shows the removal confirmation state with no resulting database action or changed total. Whether an unsaved line is removed from the form or a saved detail is deleted, deactivated, or handled another way remains unresolved.

## Screen references

- Screen 03 — product and quantity entry with a sale-date price.
- Screen 04 — one saved sample line, its calculated amount, actions, and total.
- Screen 05 — multiple distinct products and their contribution to the total.
- Screen 06 — quantity edit and updated calculated amounts.
- Screen 07 — removal state pending operation approval.
- Screen 08 — no applicable price.
- Screen 09 — quantity, duplicate, price, header, and save validation examples.

At tablet width the table shows a horizontal-scroll cue. On mobile, the rows become labeled product cards that retain product identity, unit, quantity, applicable unit price, line amount, and actions.
