# Unresolved Sales Requirements

These decisions are not settled by the reviewed schema or approved reference material. The screen labels and proposals make the gaps visible; they do not choose the production behavior. Confirm the answers with the project owner and relevant developer before implementation.

## Reference gap

1. **Student Guide.** The guide itself was not found in the repository or the requested output directory. The checked-in sample-data migration says its sample records were transcribed from the October 2026 guide, but this does not verify the full workflow or approval status. Provide the guide or confirm the relevant Sales requirements.
2. **Sprint task approval.** Sales task issues #154, #155, #160, and #140 were reviewed as open task references. Their proposed implementation details are not treated as approved requirements by this wireframe package.

## Sales header and selection

3. **Sale ID.** What is the approved ID format, generation mechanism, and assignment timing? Seeded values such as `T-001` are examples only. The open task's server-generated example is not an approval.
4. **Customer selection flow.** Should users search, select from a list, view customer details, or use another pattern? Which customer records are eligible, and is customer selection mandatory at save?
5. **Employee / salesperson.** Is `SALES.employee_id` required for a sale? Which employees can be selected, and what selection pattern should be used?
6. **Sale date validation.** Must `sale_date` be entered before adding a line or saving a sale? The column is nullable in the schema, but pricing lookup requires a date.
7. **Sale without details.** Can a header be saved with no line items? Must at least one detail exist before save or completion? Is an incomplete/draft state approved? The schema's Active/Inactive status does not establish a draft status.
8. **Header/detail permission mismatch.** What should a user do if `SALES_ADD` is granted but `SALESDETAIL_ADD` is not, especially if empty sales are disallowed?
9. **Sales read access.** The rights catalogue contains no `SALES_VIEW`. What authorizes viewing a sales list and header? Does `SALESDETAIL_VIEW` permit viewing only detail rows or also their headers? Do not infer a new permission code or relationship.

## Line-item and pricing behavior

10. **Duplicate product.** When the product is already present for the same sale, should the UI prevent selection, open the existing line for editing, or show validation feedback? The composite primary key prohibits a second `(sale_id, product_id)` row but does not choose the UI response.
11. **No applicable price.** What should the user be allowed to do when no Active price exists on or before the sale date? Should adding the line be blocked, should another product/date be selected, and may the sale otherwise be saved? Do not use a fallback or manual override unless explicitly approved.
12. **Price lookup implementation.** Migration 026's `get_product_price_as_of` helper does not filter `PRICEHIST.status`; `hope_verification.sql` applies an Active filter. Confirm and align the implementation with the approved active-only rule before development.
13. **Sale-date change.** If the date changes after products are added, should prices/amounts recalculate, remain as shown, or require review and confirmation? Is changing the date restricted after line entry?
14. **Historical price retention.** How should a prior sale amount be reconstructed or preserved when `SALESDETAIL` has no stored unit-price snapshot? Do not imply permanent price retention in this schema.
15. **Price history changes.** What should happen to an existing sale if a relevant price row is edited, deactivated, or a new effective row is added? Should the old display recalculate, remain unchanged using some other source, or trigger review?
16. **Inactive customer eligibility and history.** Can an inactive customer be selected for a new sale? How should historical sales for an inactive customer be displayed and edited?
17. **Inactive product eligibility and history.** Can an inactive product be added to a new sale? How should existing detail rows for inactive products be shown or edited?
18. **Inactive Sales and Sales Detail rows.** Verification totals include Active sales and Active details. Confirm whether inactive headers/details are visible in transaction review, whether they contribute to a displayed total, and how restoration is represented.
19. **Edit product.** Can a user replace the product on an existing line, or edit quantity only? The edit screen currently presents product identity as read-only to avoid choosing this behavior.
20. **Quantity validation.** The schema requires quantity greater than zero and stores `NUMERIC(10,2)`. Are any additional approved validation or rounding rules needed? No additional limits are assumed here.

## Removal and save feedback

21. **Unsaved versus saved line removal.** Is removing a line from the current unsaved form different from removing a saved `SALESDETAIL` row? What operation, confirmation, and total update apply to each?
22. **Saved line operation.** Is removal a physical delete, status change, or another approved operation? The existing detail row has status/stamp metadata, and open tasks propose status behavior, but this wireframe does not choose it.
23. **Restore behavior.** If a saved line is made inactive, can it be restored? How does the composite key interact with adding the same product again?
24. **Save errors.** What are the approved server validation and save-failure messages, retry behavior, and focus/error-summary pattern? Screen 09 copy is clearly illustrative and should be replaced with project-standard wording.
25. **Other validation.** Are there approved rules for customer/product unavailability, employee selection, date boundaries, or sale completion beyond the database constraints described here?

## How the prototype handles these gaps

- Screen 07 shows the removal confirmation as pending and does not imply physical deletion, soft deletion, restore, or a changed total.
- Screen 08 shows price and line amount as unavailable and offers no fallback.
- Screen 09 labels policy-dependent validation examples as illustrative or requiring confirmation.
- Screen 10 maps only existing permission codes and calls out the missing sales-read policy.
- Screen 11 shows the unresolved cases directly in the wireframe as well as in this list.

No unresolved item above is a request to add a database field, permission, or status. Resolve the behavior within approved requirements and the existing schema, or update the schema only through a separately authorized task.
