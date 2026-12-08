# Customer Balance Annotation

## Customer to transaction relationship

Customer balances are traced through linked records:

CUSTOMER.customer_id ← SALES.customer_id → SALES.sale_id ← PAYMENT.sale_id

A customer total is shown as a summary of transaction balances. No balance is an editable Customer or Sales field.

## Field and calculation map

| Label | Source or calculation | Behavior |
|---|---|---|
| Customer ID | CUSTOMER.customer_id — VARCHAR(10) primary key | Read-only identity. |
| Customer Name | CUSTOMER.customer_name — VARCHAR(100) | Read-only identity. |
| Customer Status | CUSTOMER.status — Active/Inactive | Read-only record status; it does not alone decide history visibility or new-payment eligibility. |
| Sale ID / Sale Date | SALES.sale_id / SALES.sale_date | Read-only transaction identifiers. |
| Original Sale Amount | Sum of eligible SALESDETAIL.quantity × PRICEHIST.unit_price rows for the sale date | Calculated; SALES has no stored total. Missing applicable prices must be shown as unavailable, not as zero. |
| Payments Applied | Sum of linked PAYMENT.payment_amount values under an approved status rule | Calculated; not stored on SALES. The Active-only rule is proposed by open task #141. |
| Transaction Balance | Sale total − applicable payments | Calculated; read-only. |
| Customer Balance | Sum of the customer's linked transaction balances | Calculated; read-only. Open task #159 proposes summing linked Active sales. |
| Payment State | Derived from sale total, payments, and transaction balance | Text label plus color; not a database column. |

## Illustrative sample values

The sample list uses seeded customers and sales. The checked-in fixture has zero payment rows, so sample payments and payment states are examples for the wireframes only:

- T-001 / Acme Corporation: sale amount $234.50; two illustrative payments total $234.50; remaining balance $0.00.
- T-002 / Globex Industries: sale amount $140.00; one illustrative payment of $45.00; remaining balance $95.00.
- T-003 / Initech LLC: sale amount $510.00; no illustrative payments; remaining balance $510.00.

The totals match the current verification fixture using Active PRICEHIST rows. Migration 026 and open task #140 describe inactive price-history rows as historical and eligible for as-of pricing, which can change some historical amounts. Treat the values as examples only until the price rule is confirmed.

## Proposed state labels

These definitions make the visual states understandable; the exact balance policy remains subject to confirmation.

- **Unpaid:** No applicable payments; balance equals the sale amount.
- **Partially paid:** Applicable payments are above zero and below the sale amount; balance remains above zero.
- **Paid:** Applicable payments equal the sale amount; balance is zero.
- **Negative balance:** Do not label as Paid or convert it to customer credit without an approved overpayment rule.

Open task #159 proposes keeping negative balances and not moving them between sales. It is still open. The task does not establish whether a negative transaction should have a new status label or offset another balance.

## Visibility and responsive behavior

The examples do not silently remove Inactive customers or sales. Their history and current balance treatment require confirmation. A customer with no outstanding balance is shown with $0.00 and a “No outstanding balance” label, based on the paid example.

On desktop, the balance list uses a table. Tablet keeps the table horizontally scrollable. On mobile, each row becomes a labeled card so the amount and state remain visible. Summary cards and payment-entry fields stack into one or two columns as space allows.
