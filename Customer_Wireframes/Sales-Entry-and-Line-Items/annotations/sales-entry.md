# Sales Entry Annotation

Sales Entry shows the `SALES` header separately from its associated `SALESDETAIL` rows. The header presents the read-only Sale ID, sale date, customer, and employee/salesperson. The line-item section presents products and quantities. Applicable price, line amount, and sale total are derived outputs.

## Screen map

| Screen | Review purpose |
| --- | --- |
| 01 | Empty new-sale header and empty line-item state. |
| 02 | Selected customer, employee, and date before adding products. |
| 03 | Product and quantity entry with applicable price as of the sale date. |
| 04 | One line item, actions, and calculated total. |
| 05 | Multiple distinct products and their calculated total. |
| 06 | Quantity edit and recalculated line/total example. |
| 07 | Saved-line removal confirmation with operation unresolved. |
| 08 | No applicable Active price on the selected date. |
| 09 | Header, quantity, product, price, duplicate, and save validation examples. |
| 10 | Restricted states for each existing Sales and Sales Detail right. |
| 11 | Visible unresolved sales and pricing scenarios. |

## Data and selection

The header fields map to `SALES.sale_id`, `SALES.sale_date`, `SALES.customer_id`, and `SALES.employee_id`. The detail rows map `SALESDETAIL.sale_id` and `SALESDETAIL.product_id` with `SALESDETAIL.quantity`. Product name and unit are presented from `PRODUCT`. Sample values are from the checked-in migration; all samples are identified as illustrative.

The selectors show simple controls to match neighboring wireframes, but their search pattern, requiredness, and inactive-record eligibility are unconfirmed. Active sample records are examples, not evidence that only Active records may be used.

## Visual conventions

The prototype follows the Hope design system and Customer/Product wireframe patterns: dark left navigation, compact top bar, panels, restrained teal emphasis, semantic warning/error text, inline field feedback, and permission labels near actions. Responsive layouts stack fields and convert line rows to cards on mobile.

See [`sales-header.md`](sales-header.md), [`sales-line-items.md`](sales-line-items.md), [`pricing-rules.md`](pricing-rules.md), and [`permissions.md`](permissions.md) for detailed behavior and data notes. Open decisions are listed in [unresolved sales requirements](../handoff/unresolved-sales-requirements.md).
