# Payment History Annotation

## Purpose and relationship

Payment history identifies each payment by Payment ID, date, sale, customer, amount, and Active/Inactive record status.

The relationship shown is:

CUSTOMER → SALES → PAYMENT

PAYMENT.sale_id references SALES.sale_id; the customer is reached through SALES.customer_id. The wireframe never assigns a payment directly to a customer without a transaction.

## Fields and totals

| Label | Source | Presentation |
|---|---|---|
| Payment ID | PAYMENT.payment_id — VARCHAR(8) primary key | Show the stored ID. Examples use “ID placeholder · format TBD” because the generation format is unresolved. |
| Payment Date | PAYMENT.payment_date — DATE | Read-only history value. |
| Sale ID | PAYMENT.sale_id → SALES.sale_id | Read-only transaction reference. |
| Customer Name and ID | SALES.customer_id → CUSTOMER.customer_id and CUSTOMER.customer_name | Read-only context for the linked sale. |
| Payment Amount | PAYMENT.payment_amount — NUMERIC(10,2) | Read-only currency amount. |
| Payment Status | PAYMENT.status — Active/Inactive | Read-only record status. This is not the transaction's paid/unpaid state. |
| Total payments applied | Calculated from payment rows linked to the selected sale | Read-only summary. Whether Inactive payment rows are excluded is unresolved; open task #141 proposes Active rows only. |

The sample payment rows are illustrative. The checked-in database fixture intentionally has no PAYMENT rows.

## Search, filters, and actions

The screen shows search by Payment ID or sale ID, plus customer, transaction, and status context. These controls are visual examples and do not query live records. The default Active status filter follows the open balance-task proposal; confirm whether users can see Inactive payment history and whether a status filter is approved.

History is read-only in this task. No edit, delete, void, restore, refund, or reverse action is shown.

## Permission

A dedicated PAYMENT_VIEW right does not exist. SALESDETAIL_VIEW is catalogued for sale details, but it is not mapped to payment history. The access rule for payment history must be confirmed and enforced server-side. Hiding a control in a wireframe is not authorization.
