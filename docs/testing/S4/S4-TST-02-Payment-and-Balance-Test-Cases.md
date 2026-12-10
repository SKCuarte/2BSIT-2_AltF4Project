# S4-TST-02: Payment and Balance Test Cases

## Status and scope

Test cases are documented for [issue #180](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/180).
The database sale-balance view is implemented under [issue #141](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/141)
and merged in [PR #226](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/226).
Its rollback-only synthetic verification passed in
[HOPE migrations / verify](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47982033231).

Payment recording and management were implemented under closed
[issue #156](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/156).
The transaction and customer balance implementation for
[issue #159](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/159)
is in review; its SQL verification awaits the migration workflow.

## Approved behavior and schema

- The sale-balance view calculates `balance = sale_total - active_payments`,
  including unpaid, partial, fully paid, and overpaid sales. Overpayments are
  allowed; preserve a negative balance and do not move or cap the payment
  (#141, #156).
- Only Active payments linked to a sale contribute to that sale's balance.
  Inactive payments remain visible in linked-payment status data but do not
  reduce the balance. A payment with `sale_id IS NULL` is unallocated and is
  not attributed to a sale (#141).
- Payment recording must select an Active sale and associate its `sale_id`;
  the payment form must not create unlinked/customer-level payments (#156).
  The application-schema transaction view includes customerless transactions,
  while the customer view aggregates only linked Active sales. An unresolved
  transaction leaves the customer's aggregate balance unresolved (#159).
- Migration `057_application_sales_balance_views.sql` derives balances from
  lowercase `sales`, `salesdetail`, `payment`, and `pricehist` tables. Historical
  prices remain applicable even if the price-history row is now Inactive;
  deleted sale details and inactive/deleted payments are excluded.
- `PAYMENT.payment_amount` is `NUMERIC(10,2)` with `CHECK (payment_amount > 0)`.
  The column is nullable in the base schema; the payment handler must require a
  positive amount and reject a missing amount (#156).
- Balance reads use the existing server-side `SALES / VIEW_SALE_DETAIL` right.
  The API limits regular Users to active, non-deleted rows; Admins and
  Superadmins may view inactive rows. No new right is added (#159).

## Test cases

Status values: **Passed (CI)**, **Covered (unit)**, **Pending CI** (verification
added but not yet run), or **Blocked** (behavior cannot yet be exercised).

| ID | Scenario and steps | Expected result | Status / evidence |
| --- | --- | --- | --- |
| PAY-001 | Query a sale with no linked payments. | One row is returned with the derived sale total, zero active payments, and the full unpaid balance. | **Passed (CI)** in the #226 verification. |
| PAY-002 | Query a partially paid sale, then a fully paid sale. | Active linked payments are summed; balance is sale total minus payments and is zero when fully paid. | **Passed (CI)** in the #226 verification. |
| PAY-003 | Insert payment amounts of zero and a negative value. | Both writes are rejected by the positive-amount check. | **Pending CI** — rollback-only assertions added to `db/verification/sale_payment_balances_verification.sql`; not run locally. |
| PAY-004 | Record a valid payment against an Active sale; repeat the submission and record a second partial payment. | Each payment has a unique ID and separate record; the repeated request does not create a duplicate. | **Covered (unit)** — #156 route tests cover route-bound recording and idempotent retry; no live database request was made in this workspace. |
| PAY-005 | Try a missing amount/date, inactive or missing sale, or malformed/out-of-range input. | Handler rejects the request without creating or changing a payment. | **Covered (unit)** for missing/malformed fields; database state errors were not exercised against a live database. |
| PAY-006 | Submit a payment greater than the sale total. | Record the entered amount; balance remains negative by the overpaid amount and is not clamped or moved to another sale. | **Passed (CI)** in #226; overpayment policy is approved in #141 and #156. |
| PAY-007 | Mark a linked payment Inactive and query the balance. | Inactive payment is still represented with its status but is excluded from active payments and balance reduction. | **Passed (CI)** for balance-view behavior in #226; status mutation is covered by the #156 API tests. |
| PAY-008 | Query a sale with an Active payment whose amount is NULL. | Active payment total and balance are NULL and unresolved count is reported; no misleading zero is substituted. | **Passed (CI)** in the #226 verification. |
| PAY-009 | Add an unlinked payment with `sale_id IS NULL` and query sale balances. | Unlinked payment is not included in any sale balance. The payment form must not create one. | **Passed (CI)** for view exclusion in #226; route-bound recording is covered by #156. |
| PAY-010 | Query balances for a customer with multiple Active and Inactive sales, including a sale with no customer. | Customer balance sums only linked Active sales; transaction balances remain visible for customerless sales; no unlinked payment is attributed. | **Pending CI** — rollback-only assertions added to `db/verification/application_sales_balance_views_verification.sql`. |
| PAY-011 | Verify payment status/stamp, deactivate/restore, and attempt physical deletion. | Supported status changes are audited; records remain retained and are not physically deleted. | **Pending CI** — status synchronization is covered by the existing workflow; explicit payment-row stamp and hard-delete assertions are still needed. The #144/#255 verification covers deletion of a sale with payment children, not deletion of a payment row. |
| PAY-012 | Attempt payment and balance reads/writes as unauthenticated, standard User, and authorized Sales roles. | Balance reads require `SALES / VIEW_SALE_DETAIL` server-side; Users see active rows only, and Admins/Superadmins can view inactive rows. Payment writes retain their existing administrator-only policy. | **Pending CI** — route tests cover forbidden balance reads, active-row filtering, and administrator-only payment writes; database view grants are covered by the new SQL verification. |

## Execution record

| Check | Result |
| --- | --- |
| #226 `HOPE migrations / verify` | PASS, workflow run 47982033231; covers unpaid, partial, full, overpaid, inactive, unlinked, unresolved-amount, and server-only view access cases. |
| #255 sales child-delete verification | The merged verification checks that linked active/inactive payments prevent physical deletion of a sale and that inactivating a sale preserves its payments. This does not verify payment-row mutation/deletion. |
| Added zero/negative payment amount assertions | Pending CI; `psql` is not available in this workspace. |
| Application transaction/customer balance verification | Pending CI; `psql` is not available in this workspace. |
| Payment recording and management | Implemented under #156; covered by web API unit tests, but not exercised against a live database in this workspace. |

## Unresolved items and follow-up

- **Customer-level payment allocation:** not supported by the current approved
  sale-linked payment behavior. Keep direct customer-level/unallocated payment
  entry blocked; unlinked rows remain excluded from sale balances.
- **Payment-row soft delete and audit stamp:** add explicit verification of the
  payment mutation RPC's stamps and physical-delete protection. The balance
  view's inclusion of payment status is not proof of mutation audit behavior.
- **Follow-up owner:** assignee of #180 to rerun pending CI and blocked
  application cases when #156 is available. Link any confirmed defects to the
  relevant implementation issue with reproduction steps, expected/actual
  behavior, build/environment, and severity.

No live database workflow was exercised in this workspace; application payment
routes were checked with unit tests, while the new customer-balance SQL
verification remains pending CI.
