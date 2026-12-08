# Field and Validation Specifications

This summary complements the full module handoffs and per-screen annotations copied under the module folders. Use the source schema and requirements; do not infer additional constraints from the visual examples.

## Sales

| Label | Source / value | Type and state | Validation or calculation | Permission/source note |
|---|---|---|---|---|
| Sale ID | `SALES.sale_id` (`VARCHAR(8)`) | Generated display, read-only | Format, mechanism, and assignment timing unresolved | `SALES_ADD` for adding the header; no ID sequence is implied. |
| Sale Date | `SALES.sale_date` (`DATE`) | Editable date | Used for price-as-of lookup. Save requiredness and post-entry change behavior unresolved. | `SALES_ADD` or `SALES_EDIT` for the header action. |
| Customer | `SALES.customer_id` → `CUSTOMER.customer_id` | Selector; selected customer ID/name shown | Selection pattern, requiredness, inactive eligibility, and unavailable record response unresolved. | Header access policy and `SALES_VIEW` gap remain unresolved. |
| Employee / Salesperson | `SALES.employee_id` → `EMPLOYEE.employee_id` | Selector; selected ID/name shown | Requiredness and selectable employee rules unresolved. | Header policy unresolved beyond the existing action rights. |
| Product | `SALESDETAIL.product_id` → `PRODUCT.product_id` | Selector and read-only identity display | One record per `(sale_id, product_id)`; duplicate interface response unresolved. | `SALESDETAIL_ADD`, `SALESDETAIL_VIEW`, `SALESDETAIL_EDIT`, `SALESDETAIL_DELETE` separately. |
| Unit | `PRODUCT.unit` | Read-only | Product unit; not stored in `SALESDETAIL`. | Source schema and Sales handoff. |
| Quantity | `SALESDETAIL.quantity`, `NUMERIC(10,2)` | Editable numeric input | Must be greater than zero and fit the schema precision/scale. No extra limit is assumed. Exact error copy is illustrative. | Detail add/edit right as applicable. |
| Applicable Unit Price | Derived from `PRICEHIST` | Read-only | Latest Active record with `effective_date <= sale_date` under the UIX rule. No current-price fallback. | Active-only mismatch with migration 026 helper requires reconciliation. |
| Line Amount | Derived | Read-only | `quantity × applicable unit price`; unavailable if no applicable price. Not stored in `SALESDETAIL`. | No rounding rule is established in the source requirements. |
| Sale Total | Derived | Read-only | Sum of line amounts; not stored in `SALES`. | Historical reconstruction behavior unresolved. |

## Payment and balance

| Label | Source / value | Type and state | Validation or calculation | Permission/source note |
|---|---|---|---|---|
| Payment ID | `PAYMENT.payment_id` (`VARCHAR(8)`) | Generated/read-only example | ID format and assignment time unresolved. | Payment permission mapping is missing. |
| Sale | `PAYMENT.sale_id` → `SALES.sale_id` | Proposed selector | Sale-first flow is a proposal; sale reference is nullable in migration 001. | Do not use Sales rights for payment operations without approval. |
| Customer | `SALES.customer_id` → `CUSTOMER.customer_id` | Related read-only context | Shown through `PAYMENT → SALES → CUSTOMER`; no `customer_id` is added to PAYMENT. | Customer relationship follows schema. |
| Payment Date | `PAYMENT.payment_date` (`DATE`) | Editable date | Nullable in migration 001; task source proposes requiredness. Exact rule requires confirmation. | No payment-specific right is in the reviewed catalogue. |
| Payment Amount | `PAYMENT.payment_amount` (`NUMERIC(10,2)`) | Editable numeric input | Database check requires `> 0`; schema permits NULL. Do not allow zero/negative as a valid payment or invent a maximum. | Exact requiredness and copy require confirmation. |
| Sale Total | Derived from Sales Details and applicable Price History | Read-only | Quantity × price by line; no stored total in `SALES`. Historical price policy unresolved. | See Sales pricing notes. |
| Transaction Balance | Conceptual derived value | Read-only | Sale total minus applicable payments. Inactive payment treatment and negative balance meaning unresolved. | Do not clamp to zero or treat as credit without approval. |
| Customer Balance | Conceptual derived value | Read-only | Sum of transaction balances. Inactive sales and incomplete historical amount treatment unresolved. | Source package labels calculation as proposed. |
| Payment state | Unpaid / Partially Paid / Paid display | Derived presentation | Only display when underlying values are known; overpayment treatment unresolved. `PAYMENT.status` is record activity, not this payment state. | No state is added to schema. |

## Reports and audit

All reports are read-only and have report-specific rights. Use the source report annotations for exact fields and filters; do not add fields absent from those annotations. Employee Job History report access and protected salary access are separate checks: `REPORT_EMPLOYEE_JOB_HISTORY` and `JOBHISTORY_VIEW`.

Top reports include date-range and Top N controls from their source screens. Ranking metrics in open developer/database task criteria remain proposals; Top N default/range, tie-breaking, date defaults, and missing-price treatment remain in the ambiguity register.

The Audit Viewer table uses a generic "Audit record fields" placeholder and displays no candidate database field headings. Candidate audit fields and filters remain unapproved internal references only. No final DB Admin schema, safe field allowlist, or redaction rule was confirmed. Raw `old_values` and `new_values` are not shown.

## Validation copy

Validation examples in the prototypes are marked illustrative when wording or requiredness has not been approved. Production error copy, backend error mapping, retry behavior, and field focus/error-summary patterns require the project’s normal validation standard. Preserve the known database constraints above and do not add new business constraints through client-side validation.
