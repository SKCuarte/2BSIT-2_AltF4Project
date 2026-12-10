# Unresolved Payment Requirements

This list records decisions that must be confirmed before payment and balance behavior is implemented. No item below is silently resolved by this design.

## Permission and authorization

1. Is there an approved permission or server-side policy for recording payments?
2. Is there an approved permission or server-side policy for viewing payment history?
3. Are separate edit, delete, void, or restore payment permissions required?
4. Which approved access policy allows users to view customer balances and transaction payment breakdowns?
5. May SALESDETAIL_VIEW authorize any payment-history or balance data, or must those views use a different policy? Do not assume it does.
6. How should the UI show payment actions after an authorization policy is approved, and which server-side handler enforces it?

## Payment association and selection

7. Are unallocated payments allowed?
8. Can a payment be recorded before a sale is selected?
9. Can one payment be applied to multiple sales?
10. Can a payment be reassigned from one sale to another?
11. If unallocated or multi-sale payments are approved, what additional database relationship or allocation mechanism is required?
12. Can a payment be recorded against a transaction that already has a zero balance?
13. How should zero-balance transactions appear in the payment-entry selector?
14. May users record a payment against an Inactive sale?

### Schema discrepancy to resolve

Migration 001 defines PAYMENT.sale_id as a foreign key to SALES.sale_id, but does not declare it NOT NULL. Open S4-DEV-03 (#156) says to select an Active sale and not create unlinked payments through that form. Confirm whether the schema should enforce a non-null sale reference, whether null references are permitted for another workflow, or whether the task and schema need reconciliation. The wireframe does not offer an unallocated-payment action.

## Amounts, status, and balances

15. Are overpayments permitted?
16. If overpayments are allowed, are excess amounts treated as customer credit?
17. Should an overpayment be warned about, blocked, or recorded at the entered value?
18. If overpayments are allowed, can a negative balance offset another transaction, or must it stay attached to its sale?
19. What label should a negative transaction balance use? Should a negative customer total have a separate state?
20. Should Inactive payment records be excluded from transaction payment totals?
21. Should Inactive payment records be excluded from customer payment totals and outstanding balances?
22. Should payment history include Inactive payment records, and should users be able to filter them?
23. Should Inactive sales remain visible in payment history?
24. Should Inactive sales remain included in customer balance summaries?
25. Should an Inactive sale accept new payments?
26. Should Inactive customers remain visible in historical payment records and balance summaries?
27. Can an Inactive customer receive a new payment against an existing sale?
28. Are the proposed Unpaid, Partially Paid, and Paid calculation boundaries approved, especially exact-zero and negative balances?
29. Should transaction and customer balances include only Active sale details?

Open task #141 proposes counting Active payments and preserving negative transaction balances. Open task #159 proposes summing balances for linked Active sales. Both issues are open; confirm the policies before implementation.

## Identifiers, dates, and display

30. What is the approved payment ID generation format and server-side approach within VARCHAR(8)?
31. Is there an approved payment receipt or reference format beyond payment_id?
32. What date rules apply to payment_date beyond requiring a date (for example, are future dates allowed)?
33. Is the existing $ display convention correct for payment entry and balances, given that the reviewed tables have no currency column?

## Historical sale pricing

34. How should a historical sale amount be determined if the original applicable prices are not preserved in SALESDETAIL?
35. What should happen when an eligible sale line has no applicable price? The wireframe marks its amount unavailable rather than treating it as zero.
36. What is the approved behavior when PRICEHIST records change after a sale?
37. Should inactive PRICEHIST rows remain eligible as historical prices? hope_verification.sql selects Active rows, while migration 026 and open task #140 describe inactive history as eligible for as-of calculations.
38. Does a current Inactive product still permit reconstruction of its historical sale amount? Migration 026 excludes Inactive products, while open task #140 says historical prices should remain available.

## Reference and issue status

- The Student Guide file was not located in the repository or searched Hope document folders. The sample migration header identifies its data as transcribed from an October 2026 guide, but the guide itself is still needed to confirm business wording.
- GitHub tasks #140, #141, #156, and #159 are open. Their acceptance criteria are useful design inputs but do not establish owner approval while unresolved decisions remain.
- The local S4-UIX-01 Sales Entry HTML/CSS and annotations were available. Its README references handoff files that were absent from the directory inventory.

39. Should PAYMENT.payment_date and PAYMENT.payment_amount be NOT NULL? Migration 001 permits NULL for both, while open task #156 requires a date and positive amount.

Resolve the relevant questions with the project owner and database/developer owners. Update the wireframes or implementation decision record after approval.
