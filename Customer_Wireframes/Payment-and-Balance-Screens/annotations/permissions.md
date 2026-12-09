# Payment and Balance Permission Annotations

## Catalogue review

The canonical catalogue is db/seeds/030_rights_catalogue.sql. It defines SALES_ADD, SALES_EDIT, SALES_DELETE, and SALESDETAIL_VIEW (along with Sale Detail add/edit/delete rights). It contains no dedicated Payment or Balance right and no SALES_VIEW right.

Do not add or infer PAYMENT_ADD, PAYMENT_EDIT, PAYMENT_DELETE, or PAYMENT_VIEW. SALES_ADD does not authorize payment recording; SALES_EDIT does not authorize payment editing; SALESDETAIL_VIEW does not automatically authorize payment history or balance views.

## Action-by-action decisions

| Action | Screen or control | Existing permission | Missing decision | Confirmation required |
|---|---|---|---|---|
| Record a payment | Screens 04–06 · Save Payment | None. SALES_ADD exists but is not mapped to payments. | Which approved server-side rule authorizes adding a payment; which users may see Save. | Project owner/developer must define add authorization and enforce it in the handler. |
| View payment history | Screen 07 · history page, filters, rows | None. SALESDETAIL_VIEW exists but has no payment mapping. | Whether history has a distinct read rule or an approved existing access policy. | Confirm before showing history data or implementing the endpoint. |
| View a transaction's payment breakdown | Screen 08 · transaction history and balance | SALESDETAIL_VIEW exists only for sale details; no payment-view mapping exists. | Whether payment amounts and balances share a view rule or need separate authorization. | Confirm the policy. Do not infer it from role, SALES_ADD, or SALESDETAIL_VIEW. |
| View customer balances | Screens 01–03 and 09–10 · totals and status summaries | No dedicated balance-view permission; no SALES_VIEW right. | Which approved read-access policy allows the underlying customer, sale, detail, and payment values. | Confirm the server-side Sales/read policy and the fields users may see. |
| Search or filter payment history | Screen 07 · search and selectors | No separate permission. Depends on access to payment history. | Whether the user may search across customers or only within an authorized customer/transaction. | Confirm scope and enforce it in the server query. |
| Cancel or navigate away | Screens 04–05 · Cancel and screen links | No data permission is needed for navigation alone. | Unsaved-change behavior is not defined. | Confirm whether a dirty-form warning is required; no save or discard action is implemented here. |
| Edit, delete, void, restore, refund, or reverse | Not shown | No Payment-specific rights exist. | Whether any of these operations are in scope and how they are authorized. | Keep out of implementation until approved rights and behavior exist. |

## UI visibility and backend enforcement

The chips and notes in the wireframes document unresolved visibility decisions. They are not an authorization mechanism. Once an access policy is approved, the application must enforce it on the server for pages, queries, and write handlers; hiding a button alone is insufficient.

The Sales permissions remain scoped to the actions named in the catalogue. Do not silently reuse a Sales right for a payment operation.
