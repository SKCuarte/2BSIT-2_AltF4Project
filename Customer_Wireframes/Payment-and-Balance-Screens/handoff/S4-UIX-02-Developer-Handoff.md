# S4-UIX-02 Developer Handoff

## Purpose and status

This package is a static, editable HTML/CSS design reference for Issue #169. It documents payment entry, payment history, transaction balances, customer balances, and unresolved cases. It is not a payment processor or accounting system. Controls do not save, fetch, validate, calculate live values, or enforce permissions.

The repository's Student Guide file was not found in the repository or the searched Hope document folders. The sample-data migration says its fixture was transcribed from the October 2026 guide, but it does not replace the missing guide as a requirements source.

S4-DEV-03 (#156), S4-DEV-06 (#159), S4-DBA-01 (#140), and S4-DBA-02 (#141) were reviewed. Their GitHub tasks are open and their acceptance checkboxes are not approval evidence. Behaviors taken from them are labeled as proposals wherever they remain unconfirmed.

## Screen specifications

| Screen | Purpose and components | Editable and read-only fields; actions | Expected behavior, validation, and states | Permission |
|---|---|---|---|---|
| 01 · Payment Overview | Search, transaction-reference filter, calculated total outstanding and state counts, customer summary, Payment History and Record Payment entry points. | Search and filters are illustrative. Summary values are read-only. Buttons and links are examples. | Calculate values from linked records. Show empty and unavailable-summary states without implying zero when data is unavailable. Example totals use seeded sales plus illustrative payment rows. | Payment/balance view and add mappings require confirmation. |
| 02 · Customer Balance List | Customer ID/name, outstanding amount, unpaid/partial/paid counts, account status, detail link, and zero-balance state. | Search and status selectors are examples. Balance and counts are read-only. | Customer totals trace to linked sale balances. Do not silently exclude inactive customers or assign them zero. No-results and no-outstanding states are shown. | Customer balance view policy requires confirmation. |
| 03 · Customer Balance Detail | Customer identity/status; overall balance, total sales, total payments; transaction history and detail link. | Customer and transaction fields are read-only. View Transaction and Payment History are navigational examples. | Customer balance is the sum of transaction balances. Values are illustrative; inactive-record and price rules require confirmation. | Payment/balance and transaction read policies require confirmation. |
| 04 · Payment Entry, Initial | Payment ID, Payment Date, Sale/Transaction Reference, customer context, Payment Amount, Save and Cancel. | Payment ID is read-only. Date, sale, and amount are proposed inputs. Customer is read-only until sale selection. | Sale-first flow follows open task #156. The selected sale determines customer context. Required-field and amount errors are in Screen 06. | Save Payment shows “Permission mapping requires confirmation.” |
| 05 · Payment Entry, Selected | Entry form plus sale ID/date/customer, original amount, earlier payments, outstanding balance, and derived payment state. | Payment ID, customer context, and transaction summary are read-only. Date and amount are primary inputs. | Show the balance before entry. Do not prefill amount. After approved save behavior, create a separate payment record and refresh history/balances. | Payment-add mapping and backend authorization require confirmation. |
| 06 · Validation States | Missing date/sale/amount, zero/negative amount, decimal format, unavailable sale, and overpayment examples. | No control submits; values are static examples. | For non-null amounts, the database CHECK requires a value greater than zero. Migration 001 permits NULL, so required-field handling must also be enforced. Up-to-two-decimal feedback reflects NUMERIC(10,2). Overpayment is a warning example, not accepted or blocked. | Save authorization remains unresolved. |
| 07 · Payment History | Search, customer/transaction context, status filter, payment rows, total applied, and state. | Search/filter controls are examples; rows and total are read-only. | Identify payments by ID, date, sale, customer, amount, and record status. Inactive-row visibility and balance inclusion need confirmation. | No PAYMENT_VIEW exists; SALESDETAIL_VIEW is not assumed to cover payment history. |
| 08 · Transaction Payment Breakdown | Sale/customer/date summary, multiple payment rows, total applied, outstanding balance, and formula strip. | All values are read-only. No payment edit/delete control is shown. | Two illustrative payments relate to one sale. Balance is sale amount minus applicable payments; status and inactive-payment rules are proposals. | Transaction/payment read policy requires confirmation. |
| 09 · Customer Balance Summary | Customer identity, total sales, total payments, overall balance, and transaction breakdown. | All amounts and states are read-only. | Customer total must equal the sum of linked transaction balances. Missing sale totals remain unavailable, not zero. | Customer and payment/balance read policy requires confirmation. |
| 10 · Unpaid, Partial, and Paid States | Three comparable examples with original amount, payments, balance, label, and derivation notes. | All fields are read-only examples. | Unpaid shows no applicable payments; partial shows a positive remainder; paid shows a zero remainder. A negative balance has no approved label. | View policy requires confirmation. |
| 11 · Unresolved Scenarios | Unallocated payment, overpayment, inactive payment/sale/customer, no payment history, and missing historical price. | No scenario has an enabled action. | Every unresolved behavior is labeled. The unallocated-payment card also notes that migration 001 permits a null sale ID. | Payment and balance view/add policies require confirmation. |


## Empty, error, and confirmation states

- **01 · Payment Overview:** Show an explicit no-results state when filters match no customers or sales. If a sale total cannot be resolved, show it as unavailable and flag the summary as incomplete; do not replace it with zero. The Record Payment action stays labeled with the open permission decision.
- **02 · Customer Balance List:** Show a no-match message for an empty search, a distinct no-outstanding state for a calculated zero balance, and “REQUIRES CONFIRMATION” for inactive-customer values whose inclusion is undecided.
- **03 · Customer Balance Detail:** Show an empty transaction-history message when no linked sales are available. Mark unresolved transaction amounts as unavailable. Keep the customer balance read-only.
- **04 · Payment Entry, Initial:** The unselected sale is the initial empty state; Customer remains a read-only prompt until a sale is chosen. Required-field feedback appears inline. A failed permission check must not reveal or accept a payment write; the approved access message is still to be confirmed.
- **05 · Payment Entry, Selected:** If the sale or its customer cannot be loaded, clear or withhold the dependent context and show a selection error. If the sale total cannot be reconstructed, show unavailable rather than zero. Confirm the balance before entry; do not imply that an amount over the balance is accepted or blocked.
- **06 · Validation States:** Keep missing date, missing sale, empty/zero/negative amount, invalid decimal format, and unavailable-sale feedback beside the field or selection. The overpayment example is a warning marked “REQUIRES CONFIRMATION,” not a validation outcome.
- **07 · Payment History:** Show a no-payments state when a selected sale has no history and an unavailable/error state if history cannot be retrieved. Whether Inactive rows appear or contribute to the total requires confirmation.
- **08 · Transaction Payment Breakdown:** Show “No payment history” when there are no rows. Keep the sale amount unavailable if pricing cannot be resolved. No edit/delete confirmation dialog is in scope.
- **09 · Customer Balance Summary:** Show a no-linked-sales state separately from a calculated zero balance. If one or more sale amounts are unavailable, flag the customer total as incomplete instead of presenting a partial total as final.
- **10 · Payment States:** Use the three text labels shown only when the relevant values are known. Show an unresolved state for a negative balance or unknown amount; do not map it to Paid.
- **11 · Unresolved Scenarios:** Keep each example visibly labeled. No action is enabled for unallocated payments, overpayments, inactive-record handling, or missing historical prices until the relevant decision is approved.

These are handoff display expectations for the wireframe. Exact production error copy, API error behavior, and authorization messages still need approval where the developer tasks do not define them.

## Field specifications and database sources

| UI field | Source | Stored or calculated | Handoff behavior |
|---|---|---|---|
| Payment ID | PAYMENT.payment_id (VARCHAR(8), primary key) | Stored | Read-only and generated server-side after an identifier approach is confirmed. Do not invent the format. |
| Payment Date | PAYMENT.payment_date (DATE) | Stored | Editable. Required by open task #156, although migration 001 permits NULL. |
| Customer | SALES.customer_id → CUSTOMER.customer_id; display CUSTOMER.customer_name | Retrieved context | Read-only after a sale is selected. Never independent from the selected sale. |
| Sale / Transaction Reference | PAYMENT.sale_id → SALES.sale_id (VARCHAR(8) foreign key) | Stored | Proposed required selector. Migration 001 does not declare the column NOT NULL; confirm this discrepancy. |
| Payment Amount | PAYMENT.payment_amount (NUMERIC(10,2), CHECK > 0) | Stored | Editable and greater than zero. Migration 001 permits NULL, so confirm required-field enforcement in the schema or handler. Do not add a business maximum. |
| Original Sale Amount | SALESDETAIL.quantity × applicable PRICEHIST.unit_price, summed for eligible lines | Calculated | No total is stored in SALES. Show unavailable if a price cannot be resolved. Historical price behavior needs confirmation. |
| Total Payments Applied | Linked PAYMENT.payment_amount rows | Calculated | Open task #141 proposes counting Active rows only. Confirm before implementation. |
| Transaction Balance | Sale total − applicable payments | Calculated | Read-only; never enter or overwrite. Negative-balance meaning is unresolved. |
| Customer Balance | Sum of linked transaction balances | Calculated | Read-only. Open task #159 proposes linked Active sales; confirm inactive and negative-balance handling. |
| Payment Status | Sale amount and applicable payment total | Calculated | Unpaid / Partially Paid / Paid labels are examples, not stored values. PAYMENT.status separately means Active/Inactive record state. |
| Record activity | PAYMENT.status, SALES.status, CUSTOMER.status | Stored | Display status separately from payment state. Do not infer history visibility or eligibility from status alone. |
| Audit metadata | PAYMENT.stamp (VARCHAR(80)) | Stored metadata | Server-maintained; not an editable field. Open task #156 proposes server-side action, actor, and time. |

The project prototypes use $ for currency formatting. There is no currency column in the reviewed schema.

## Calculation notes

1. **Sale total:** Sum each eligible line's quantity multiplied by the applicable unit price from PRICEHIST on or before the sale date. No duplicated sale total is stored. If a required price is missing, do not replace it with zero or silently omit the line.
2. **Historical price conflict:** db/verification/hope_verification.sql filters PRICEHIST to Active rows. Migration 026 and open S4-DBA-01 (#140) say inactive history rows remain eligible for as-of pricing. Confirm which behavior is approved, whether an Inactive product can still resolve historical prices, and how historical amounts remain stable after later price changes. Migration 026 filters out currently Inactive products; open task #140 says they should not lose historical sale prices. SALESDETAIL does not store a unit-price snapshot.
3. **Applicable payments:** Sum payment amounts linked by sale ID. Open S4-DBA-02 (#141) proposes counting Active PAYMENT rows only. Inactive-payment treatment is unconfirmed.
4. **Transaction balance:** Conceptually, sale total minus applicable payments. Do not clamp negative values to zero. Negative-balance treatment and labeling remain unapproved.
5. **Customer balance:** Conceptually, sum balances for sales linked to the customer. Open task #159 proposes using linked Active sales. Confirm inactive-sale and inactive-customer visibility/inclusion.
6. **States:** Unpaid means no applicable payments; Partially Paid means payments are greater than zero and below the sale total; Paid means payments equal the sale amount and balance is zero. Confirm how overpayments are labeled and whether the equality rule is approved.

All displayed amounts are illustrative. The seeded fixture has no PAYMENT records.

## Interaction specifications

- Open Payment Overview or Customer Balances only after the read-access policy is approved.
- To record a payment, choose a sale first. Include the sale ID/date and associated customer in the same choice or adjacent context. Load the customer from the selected sale; do not allow an unrelated customer value.
- Enter Payment Date and Payment Amount. Do not automatically set the amount to the outstanding balance.
- Show previous payments and the calculated remaining balance before Save.
- Validate required date/sale/amount and the database positive-amount constraint. Keep feedback next to its field.
- After a confirmed successful save, persist one payment record associated with one sale, then refresh that sale's history and calculated customer/transaction balances. This is conceptual; the prototype has no save behavior.
- The customer balance is a summary of individual transaction balances. Keep each transaction amount and balance visible so the customer total can be traced.
- Do not add unallocated-payment, multi-sale allocation, editing, deletion, voiding, refund, reversal, or restore interactions without approved requirements.
- Show open scenarios with visible UNRESOLVED, REQUIRES CONFIRMATION, or PROPOSED — NOT APPROVED labels.

## Permission behavior

See annotations/permissions.md for action-by-action mapping. No payment-specific add, edit, delete, or view code exists in the current rights catalogue. Do not reuse SALES_ADD, SALES_EDIT, or SALESDETAIL_VIEW for payment operations without an approved mapping. UI visibility is not backend authorization.

## Responsive layout

- **Desktop:** 240 px dark sidebar, top bar, four-column metric cards where space permits, and full transaction tables.
- **Tablet:** Sidebar becomes a compact horizontal screen navigation. Forms and summary cards use fewer columns; transaction tables retain horizontal scrolling.
- **Mobile:** Form fields and summaries stack. Data tables turn into labeled row cards; transaction IDs, amounts, statuses, and actions remain visible. No information depends on color alone.
- **Dialog states:** No payment edit/delete dialogs are in scope. Validation and unresolved overpayment examples stay inline and do not cover transaction context.

## Reference notes

- S4-UIX-01 Sales Entry HTML/CSS and screenshots were present in /home/blck/Documents/Hope, Inc/Sprint_4/S4-UIX-01/. Its README references a handoff and unresolved-requirements document that were not in the directory inventory. Existing header/line-item annotations and wireframes were reviewed.
- The Student Guide file could not be located. db/migrations/002_hope_sample_data.sql says its fixture was transcribed from the October 2026 guide.
- db/verification/hope_source_differences.md, hope_verification.sql, price_as_of_verification.sql, migrations 001/026, and db/seeds/030_rights_catalogue.sql were reviewed.
- GitHub tasks #140, #141, #154, #155, #156, #159, and #160 are open. Their unapproved or incomplete criteria are treated as proposals where the brief requires confirmation.
