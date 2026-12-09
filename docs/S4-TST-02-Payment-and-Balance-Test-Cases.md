# S4-TST-02: Payment and Balance Test Cases

## Status and scope

Test cases are documented for [issue #180](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/180).
The database sale-balance view is implemented under [issue #141](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/141)
and merged in [PR #226](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/226).
Its rollback-only synthetic verification passed in
[HOPE migrations / verify](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47982033231).

Payment recording and the customer-level balance view are not implemented yet;
they are tracked by open [issue #156](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/156)
and [issue #159](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/159).
Application-level payment creation, status changes, and authorization tests
remain blocked until those implementations and policies are available.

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
  Customer balances, if implemented, aggregate balances of linked Active sales
  rather than allocating a payment directly to a customer (#159).
- `PAYMENT.payment_amount` is `NUMERIC(10,2)` with `CHECK (payment_amount > 0)`.
  The column is nullable in the base schema; the payment handler must require a
  positive amount and reject a missing amount (#156).
- The current rights catalogue has no payment-specific add right. Payment and
  balance authorization must remain blocked until the approved server-side
  Sales access rule is confirmed (#156, #159). Do not invent a right.

## Test cases

Status values: **Passed (CI)**, **Pending CI** (verification added but not yet
run), or **Blocked** (application behavior/policy cannot yet be exercised).

| ID | Scenario and steps | Expected result | Status / evidence |
| --- | --- | --- | --- |
| PAY-001 | Query a sale with no linked payments. | One row is returned with the derived sale total, zero active payments, and the full unpaid balance. | **Passed (CI)** in the #226 verification. |
| PAY-002 | Query a partially paid sale, then a fully paid sale. | Active linked payments are summed; balance is sale total minus payments and is zero when fully paid. | **Passed (CI)** in the #226 verification. |
| PAY-003 | Insert payment amounts of zero and a negative value. | Both writes are rejected by the positive-amount check. | **Pending CI** — rollback-only assertions added to `db/verification/sale_payment_balances_verification.sql`; not run locally. |
| PAY-004 | Record a valid payment against an Active sale; repeat the submission and record a second partial payment. | Each payment has a unique ID and separate record; the repeated request does not create a duplicate. | **Blocked** — recording form/handler is tracked in #156. |
| PAY-005 | Try a missing amount, missing date, inactive/missing sale, or malformed/out-of-range input. | Handler rejects the request without creating or changing a payment. | **Blocked** — #156; the database amount column itself is nullable. |
| PAY-006 | Submit a payment greater than the sale total. | Record the entered amount; balance remains negative by the overpaid amount and is not clamped or moved to another sale. | **Passed (CI)** in #226; overpayment policy is approved in #141 and #156. |
| PAY-007 | Mark a linked payment Inactive and query the balance. | Inactive payment is still represented with its status but is excluded from active payments and balance reduction. | **Passed (CI)** for balance-view behavior in #226; payment status mutation is **Blocked** — #156. |
| PAY-008 | Query a sale with an Active payment whose amount is NULL. | Active payment total and balance are NULL and unresolved count is reported; no misleading zero is substituted. | **Passed (CI)** in the #226 verification. |
| PAY-009 | Add an unlinked payment with `sale_id IS NULL` and query sale balances. | Unlinked payment is not included in any sale balance. The payment form must not create one. | **Passed (CI)** for view exclusion in #226; form behavior is **Blocked** — #156. |
| PAY-010 | Query balances for a customer with multiple Active and Inactive sales, including a sale with no customer. | Customer balance sums only linked Active sales; transaction balances remain visible for customerless sales; no unlinked payment is attributed. | **Blocked** — customer-level balance view is tracked in #159. |
| PAY-011 | Verify payment status/stamp, deactivate/restore, and attempt physical deletion. | Supported status changes are audited; records remain retained and are not physically deleted. | **Blocked** — payment mutation behavior is not implemented in #156. The separate #144/#255 verification confirms payments prevent hard deletion of their parent sale; it does not verify payment-row deletion. |
| PAY-012 | Attempt payment and balance reads/writes as unauthenticated, standard User, and authorized Sales roles. | Each request follows the approved Sales access policy; denial occurs server-side and no payment data leaks. | **Blocked** — payment/balance permission mapping is unresolved in #156 and #159. |

## Execution record

| Check | Result |
| --- | --- |
| #226 `HOPE migrations / verify` | PASS, workflow run 47982033231; covers unpaid, partial, full, overpaid, inactive, unlinked, unresolved-amount, and server-only view access cases. |
| #255 sales child-delete verification | The merged verification checks that linked active/inactive payments prevent physical deletion of a sale and that inactivating a sale preserves its payments. This does not verify payment-row mutation/deletion. |
| Added zero/negative payment amount assertions | Pending CI; `psql` is not available in this workspace. |
| Payment recording, customer aggregation, and role matrix | Blocked pending #156/#159 and approved authorization policy. |

## Unresolved items and follow-up

- **Payment authorization:** confirm the server-side Sales read/write policy with
  the policy owner before testing role-specific allow/deny behavior. Do not add
  or assume a payment-specific right.
- **Customer-level payment allocation:** not supported by the current approved
  sale-linked payment behavior. Keep direct customer-level/unallocated payment
  entry blocked; unlinked rows remain excluded from sale balances.
- **Payment-row soft delete and audit stamp:** verify when #156 implements the
  recording/status operations. The balance view's inclusion of payment status
  is not proof of mutation audit behavior.
- **Follow-up owner:** assignee of #180 to rerun blocked application cases when
  #156/#159 are available and capture evidence. Link any confirmed defects to
  the relevant implementation issue with reproduction steps, expected/actual
  behavior, build/environment, and severity.

No live payment recording or customer-balance application workflow was
available in this workspace. Do not mark the blocked cases as passed.
