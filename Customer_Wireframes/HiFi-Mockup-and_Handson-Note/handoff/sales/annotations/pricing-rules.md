# Pricing Rules Annotation

## Applicable price

For a product and sale date, show the latest **Active** `PRICEHIST` record whose `effective_date` is on or before the sale date. In notation:

`Applicable Unit Price = latest Active price where effective_date <= sale_date`

The price shown is read-only and may differ from the product's current price. A future-effective price and an inactive history row are not eligible under this rule. The user brief and `db/verification/hope_verification.sql` establish the active-only interpretation used by these screens.

## No applicable price

If no qualifying Active row exists, show an explicit unavailable state. Do not substitute today's price, the next future price, or zero. Do not calculate or display a line amount. Screen 08 uses P-005 with sale date 2026-10-04, before the seeded Active price effective 2026-10-05. The exact next action and whether line entry or saving must be blocked require confirmation.

## Calculated amounts

- `Line Amount = Quantity × Applicable Unit Price`
- `Sale Total = Sum of all displayed line amounts`

These are derived outputs, not editable inputs. The existing `SALESDETAIL` schema has no stored unit-price or line-amount column, and `SALES` has no stored total column. The schema therefore does not establish a permanent price snapshot for a sale.

## Implementation discrepancy and history changes

Migration 026's `get_product_price_as_of` helper does not filter `PRICEHIST.status`, while the active-only rule in `hope_verification.sql` does. The wireframes follow active-only selection. Confirm which shared query implementation developers should use and align it with the approved requirement.

The approved behavior for a price-history edit, deactivation, or new effective row after a sale exists is not established. Nor is it established whether changing the sale date should recalculate existing line amounts or require review. Do not imply that the original price is preserved in `SALESDETAIL` or that historical totals are automatically recalculated.
