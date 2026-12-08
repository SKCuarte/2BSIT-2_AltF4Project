# Cross-Module Interaction Notes

## Prototype behavior

The mockups are static references. Sales and Payment screens are selectable anchors; Reports and Audit Viewer use local JavaScript only to switch among the states already present in their source files. Controls do not write records, issue network requests, query reports, change permissions, or update balances.

## Navigation and state transitions

- The package `index.html` links to each independent module prototype and its handoff.
- Sales links jump between the 11 `screen-frame` sections. A selected section is shown alone for review.
- Payment links jump between the 11 payment/balance screen sections. Its rendered-state source pages are stored under `mockups/payment-balance/assets/capture-pages/` for reproducible screenshots.
- Reports switch among seven report views and their results, empty, denied, and Job History authorization states. Print and Save as PDF open the browser print dialog from the report prototype only.
- Audit Viewer switches among eligible Superadmin, Admin denied, Regular User denied, and ineligible Superadmin states. Restricted states show no audit rows or metadata.

These are design navigation patterns, not a production cross-module workflow.

## Visible controls and handoff

| Control group | Purpose in the mockup | Permission/access context | Feedback and open behavior |
|---|---|---|---|
| Sales header Save, Add Product, Edit, Remove | Show Sales header and detail actions | Separate `SALES_ADD`, `SALES_EDIT`, `SALES_DELETE`, `SALESDETAIL_VIEW`, `SALESDETAIL_ADD`, `SALESDETAIL_EDIT`, `SALESDETAIL_DELETE` | No save or detail operation executes. Header read access and several workflows remain unresolved. |
| Payment sale selection, amount/date fields, Save Payment | Show a sale-linked payment entry proposal | Payment rights are absent from the reviewed catalogue | Selection and validation examples are static. Authorization, allocation, and post-save feedback remain unresolved. |
| Balance and history links | Trace customer balance to sales and payments | Payment/balance read permission mapping is not established | Values are illustrative and not computed live. Inactive-record treatment remains unresolved. |
| Report navigation and filters | Select one of seven read-only reports and display sample criteria | Each report uses its own `REPORT_*` right | State controls switch views locally. Filter submit does not query a source. |
| Print / Save as PDF | Open the browser print dialog for the active report | Same report access and field visibility must apply | Browser print CSS hides navigation and controls. Job History salary requires both report and history rights. |
| Audit state selector | Show access eligibility examples | Eligible Superadmin role/account rule; no new audit right | Proposed filters remain disabled and marked for DB Admin confirmation; the table uses a generic placeholder. No export or record detail is enabled. |

## Keyboard and focus behavior

The source CSS uses visible `:focus-visible` styling and native links, buttons, labels, and form controls. Keep those patterns in the production implementation. Any production modal, menu, or custom selector must receive a separate keyboard and focus specification if introduced; the mockups do not establish one.

## Save, cancel, errors, and confirmations

The screens show button labels and illustrative validation states, but there is no real save, cancel, error, success toast, or confirmation action in the prototypes. Production copy and feedback timing must follow the approved application behavior. Do not infer a successful save from the presence of a Save button. Sales line removal, payment editing/deletion, and other consequential operations remain documented as unresolved where the source does not define them.

## Control reference by module

The following lists describe the visible control groups in the copied screens. Their expected results describe the design reference only; none of the controls runs a production operation.

### Sales controls

| Control | Purpose and expected result | Permission | Validation / feedback / open item |
|---|---|---|---|
| Sale Date | Supplies the as-of date used by the Price History lookup. | Header action follows `SALES_ADD` or `SALES_EDIT`. | Date validity and requiredness are not fully established. Changing it after line entry may change applicable prices; recalculation and review behavior remain unresolved. |
| Customer selector | Shows a selected customer ID/name in the sale header. | Header view/action mapping remains unresolved; no `SALES_VIEW` exists. | Search/list pattern, requiredness, inactive eligibility, and unavailable-record feedback require confirmation. |
| Employee/Salesperson selector | Shows the employee associated with the header. | Header action follows the relevant Sales action right. | Requiredness and selectable employee rules require confirmation. |
| Product selector and Add Product | Shows product identity, unit, and the applicable price for the sale date. | `SALESDETAIL_ADD`; viewing rows separately uses `SALESDETAIL_VIEW`. | Duplicate response is unresolved. If no qualifying active price exists, show unavailable price and no line amount; whether to block or continue is unresolved. |
| Quantity input | Supplies the editable transaction quantity. | Add uses `SALESDETAIL_ADD`; edit uses `SALESDETAIL_EDIT`. | Must be greater than zero and fit `NUMERIC(10,2)`. Exact validation copy is illustrative. |
| Edit line | Opens the quantity-edit state for the selected product. | `SALESDETAIL_EDIT`. | Unit price and amount remain read-only; sale-date price refresh behavior remains unresolved. |
| Remove line | Shows the removal confirmation state for the selected row. | `SALESDETAIL_DELETE`. | Current source marks the operation pending; saved row deletion/status semantics are unresolved. |
| Save Sale | Represents submission of the Sales header. | `SALES_ADD` for a new header; `SALES_EDIT` for edit. | Empty-sale eligibility, required fields, generated ID, and server feedback are unresolved. No save is performed. |
| Cancel and screen index links | Return to a review screen or select another illustrated state. | Navigation visibility is not a production access rule. | Anchor navigation only; no unsaved transaction state exists. |

### Payment and Balance controls

| Control | Purpose and expected result | Permission | Validation / feedback / open item |
|---|---|---|---|
| Customer search/status filter | Narrows the illustrative balance list. | Customer-balance read permission is not defined in the reviewed catalogue. | Static controls; query behavior, inactive history visibility, and read access require confirmation. |
| Sale/transaction selector | Selects the sale to which the proposed payment entry is linked and displays related customer context. | Payment add right is not defined. | Sale-first selection is a proposal. Nullability of `PAYMENT.sale_id` and requiredness need confirmation. |
| Payment Date | Captures the payment date. | Payment add right is not defined. | `PAYMENT.payment_date` is nullable in the base migration; requiredness proposed by task text needs confirmation. |
| Payment Amount | Captures a positive amount with two decimal places. | Payment add right is not defined. | `PAYMENT.payment_amount` is `NUMERIC(10,2)` with a `> 0` check. The schema permits NULL; requiredness and overpayment behavior need confirmation. |
| Save Payment | Represents a payment write linked to a sale. | No payment-specific catalogue permission is present. | Does not save. Allocation, authorization, success/failure feedback, and balance refresh rules remain unresolved. |
| Balance/history/detail links | Navigate among illustrative customer and transaction summaries. | No payment/balance view right is defined in the catalogue. | Values are sample content. Inactive record inclusion and incomplete historical totals remain unresolved. |
| Cancel and state navigation | Select another review screen. | Not an authorization rule. | Static anchor navigation; no cancellation of an actual payment occurs. |

### Report controls

| Control | Purpose and expected result | Permission | Validation / feedback / open item |
|---|---|---|---|
| Report navigation | Selects one of seven read-only report screens. | The selected report's own `REPORT_*` code. | Restricted state contains no report rows. Whether unavailable links are hidden or lead to a denied state is unresolved; direct access must be denied. |
| Date range | Defines the report period for Top Customers, Top Products, and Top Sales. | Corresponding report code. | Inclusive range is in open task criteria; defaults, requiredness, and timezone need confirmation. |
| Top N | Requests the number of ranking rows. | Corresponding report code. | Positive N appears in task criteria; integer/range/default and exact validation remain unresolved. |
| Generate Report | Shows the intended report action. | Corresponding report code. | Local prototype displays static feedback only; no query runs. No backend response is invented. |
| Results / Empty / Restricted state controls | Lets reviewers inspect screen states. | State switches do not grant access. | Local JavaScript switches static panels. Employee Job History includes separate report-only and no-report states. |
| Print / Save as PDF | Opens the browser print dialog for the active report. | Same report and field-level rights as screen view. | No report is generated; print output must not bypass salary or other field restrictions. |

### Audit Viewer controls

| Control | Purpose and expected result | Permission/access | Validation / feedback / open item |
|---|---|---|---|
| Access-state selector | Lets reviewers inspect eligible and denied examples. | Eligible Superadmin role/account rule; no audit permission code. | Local state switch only. Restricted states expose no audit rows or metadata. Eligibility edge cases remain unresolved. |
| Proposed date/table/action/actor/key filters | Illustrate fields that may be considered after DB Admin approval. | Eligible Superadmin only if confirmed. | Inputs are disabled and visibly marked for DB Admin confirmation; no query is executed. |
| Audit record fields placeholder | Show a generic provisional heading without values. | Eligible Superadmin only if the final contract permits it. | The placeholder remains unapproved. No candidate column headings, raw JSON, credential, password, token, or secret values appear. |
| Record detail/export controls | None are shown. | No approved rule. | Do not add details, print, export, edit, delete, or restore controls until approved. |
