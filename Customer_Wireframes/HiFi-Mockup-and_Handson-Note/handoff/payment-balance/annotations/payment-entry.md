# Payment Entry Annotation

## Selection sequence

Choose a sale first. The customer is displayed from that sale through SALES.customer_id → CUSTOMER.customer_id; it is not an independent selector. This keeps the customer context aligned with PAYMENT.sale_id.

Open developer task #156 proposes selecting an Active sale and preventing unlinked payments in this form. The task is still open. Migration 001 defines a foreign key from PAYMENT.sale_id to SALES.sale_id but does not declare sale_id NOT NULL. The form shows sale-first selection as a proposal and calls out the schema discrepancy. It does not offer an unallocated-payment workflow.

## Field map

| Label | Source or calculation | Behavior |
|---|---|---|
| Payment ID | PAYMENT.payment_id — VARCHAR(8), primary key | Read-only; show “Assigned on save.” Server-side generation is proposed by #156. Do not show a numbering pattern until one is approved. |
| Payment Date | PAYMENT.payment_date — DATE | Editable date input. Required by open task #156; nullable in migration 001. |
| Sale or Transaction Reference | PAYMENT.sale_id → SALES.sale_id — VARCHAR(8) foreign key | Select first. sale_id is nullable in migration 001; requiring it in the form follows open task #156 and needs owner/database confirmation. |
| Customer | SALES.customer_id → CUSTOMER.customer_id | Read-only context loaded from the selected sale. Do not offer an unrelated customer selector. Both relationships can be nullable in migration 001. |
| Payment Amount | PAYMENT.payment_amount — NUMERIC(10,2), CHECK payment_amount > 0 | Editable currency input. Must be greater than zero. Migration 001 permits NULL, so the required-field behavior comes from open task #156 and needs schema/handler confirmation. Show no extra business maximum and do not prefill the outstanding balance. |
| Original Sale Amount | Derived from SALESDETAIL.quantity × applicable PRICEHIST.unit_price, summed over eligible lines | Read-only. Not stored in SALES; historical price eligibility has conflicting sources and requires confirmation. |
| Previously Applied Payments | Sum of linked PAYMENT.payment_amount rows | Read-only calculated preview. Open task #141 proposes Active payments only; confirm before implementation. |
| Outstanding Balance | Original sale amount − applicable payments | Read-only calculated preview. It is not a form field and cannot be overwritten. |
| Payment Status | Derived from sale total and applicable payment total | Read-only. Distinct from PAYMENT.status, which is the record's Active/Inactive state. |

## Form behavior

1. Show Payment ID as “Assigned on save.”
2. Ask the user to select a sale. Include sale ID, date, and customer name in each choice.
3. Display the associated customer as read-only context after sale selection.
4. Show the sale date, original amount, previously applied payments, balance, and payment state as read-only context.
5. Ask for Payment Date and Payment Amount. The amount is entered by the user and is not automatically set to the balance.
6. Validate required inputs and the existing positive-amount constraint. Illustrative field messages appear below each input.
7. Keep Save Payment annotated with “Permission mapping requires confirmation.” No payment permission is currently catalogued.
8. After authorization and save behavior are approved, a successful save would create its own payment record and refresh history and calculated balances. This is conceptual behavior, not a functional prototype.

## Validation examples

- Missing date: “Enter a payment date.”
- Missing sale: “Select a sale to continue. The customer is loaded from that sale.”
- Empty amount: “Enter a payment amount.”
- Zero amount: “Enter an amount greater than $0.00.”
- Negative amount: “Payment amount must be greater than zero.”
- Invalid decimal format: “Enter a valid amount with up to two decimal places.”
- Unavailable selection: “This sale is unavailable. Choose an eligible sale.”
- Amount above the displayed balance: show a warning marked “REQUIRES CONFIRMATION.” Do not claim the entry is accepted or blocked. Task #156 proposes recording the full amount, but its approval state is open.

The numeric scale supports two fractional digits, and the CHECK rejects non-null amounts at or below zero. Migration 001 does not mark payment_amount NOT NULL, so the UI and server must not rely on the CHECK to reject an empty value. The screen does not invent a separate business maximum. Do not add payment method, bank reference, receipt attachment, or unrelated input fields.

## Status and handoff notes

The schema has PAYMENT.status with Active/Inactive values and stamp metadata. Neither appears as a user-editable form input. Task #156 proposes creating payments as Active and setting stamp on the server; those are open task requirements, not approval evidence.

The existing Product and Price History wireframes use dollar formatting. The database has no currency column; $ is used here as the project's visual convention. Confirm currency display policy if the application supports more than one currency.
