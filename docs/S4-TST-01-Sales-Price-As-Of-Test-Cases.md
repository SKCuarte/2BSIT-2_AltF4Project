# S4-TST-01: Sales Transaction and Price-as-of-Date Test Cases

## Status and scope

Test cases are documented for the sales header, line-item, and historical-price
requirements in [issue #179](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/179).
Application-level sales creation and line-item management are blocked because
the corresponding implementations are tracked as open [issue #154](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154)
and [issue #155](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/155).

The database price-as-of helper and `sales_line_amounts` view are implemented
under [issue #140](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/140)
and merged in [PR #225](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/225).
Its synthetic, rollback-only verification passed in
[HOPE migrations / verify](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47970395391).

## Approved behavior and schema

- Resolve a sale-line price from the latest `PRICEHIST` row whose
  `effective_date` is on or before `sale_date`; do not use a later/current price.
- Historical price resolution includes inactive price-history rows and still
  works after the product is marked Inactive, as specified in #140.
- New sale lines may be added only for Active products; if no effective price
  exists, the line must not be saved and the UI must not substitute zero, as
  specified in #155.
- The database derives line amounts and totals; sale-line requests must not
  supply or persist a duplicated unit price or amount.
- `SALESDETAIL.quantity` is `NUMERIC(10,2)` with `CHECK (quantity > 0)`.
  The column is nullable in the current base schema, so direct SQL permits
  `NULL`; server handling of a missing quantity must be verified when #155 is
  implemented.
- `PRICEHIST.unit_price` uses `NUMERIC(10,2)` and a database check of
  `unit_price >= 0`; the supported price-history RPC requires a positive value.
  A sale-line endpoint must not accept client-supplied prices.

## Test cases

Status values: **Passed (CI)**, **Pending CI** (verification added but not yet
run), or **Blocked** (application behavior cannot yet be exercised).

| ID | Scenario and steps | Expected result | Status / evidence |
| --- | --- | --- | --- |
| SALE-001 | Create a sale with a date, active customer, and active salesperson. Submit twice concurrently. | Server generates a unique ID, validates both references and statuses, saves Active, and sets the server-side audit stamp. | **Blocked** — sale-header implementation is tracked in #154. |
| SALE-002 | Omit or submit an unknown/inactive customer or salesperson. | Request is rejected; no sale is created. | **Blocked** — #154. |
| LINE-001 | Add and edit a line for an active product with a positive quantity. | Line is saved; price and amount are derived from sale date and quantity, not accepted from the client. | **Blocked** — line-item implementation is tracked in #155. |
| LINE-002 | Try zero, negative, missing, excess-scale, and out-of-range quantities. | Zero and negative are rejected by the positive-quantity check; out-of-range values are rejected by the numeric type. `NUMERIC(10,2)` rounds excess scale at the database boundary; whether the API rejects that input is an implementation rule to verify. Missing quantity must be rejected by the API because the database column is nullable. | **Pending CI** for zero/negative database values; excess-scale and missing-quantity request handling are **Blocked** until #155. |
| LINE-003 | Submit a client-supplied unit price or line amount. | Client values are rejected or ignored; persisted/viewed values are derived from approved price history. | **Blocked** — #155 implementation is not present. |
| LINE-004 | Add a second line for the same product; then try again after soft-deactivating the first line. | Duplicate is prevented; the approved restore behavior is used for the inactive line. | **Blocked** — #155. |
| LINE-005 | Deactivate an existing sale line. | Status becomes Inactive; the row is preserved and excluded from active sale totals. | **Passed (CI)** for the derived view's active-only total behavior in #225; application mutation is **Blocked** — #155. |
| PRICE-001 | Use the latest history before a sale date when a later price change exists. | Historical sale uses the earlier applicable price, not the later price. | **Passed (CI)** in the #225 verification; the new explicit boundary assertions are **Pending CI**. |
| PRICE-002 | Test a sale dated before, exactly on, and immediately after a price's effective date. | Before uses the prior price; on the effective date uses the new price; after continues to use the latest price effective by then. | **Pending CI** — added to `db/verification/sales_line_amounts_verification.sql`; not executed locally. |
| PRICE-003 | Give a sale line no price-history row on or before its sale date. | View exposes NULL resolved price/amount, a positive unresolved-line count, and NULL sale total; application must refuse to save the line rather than use zero. | **Passed (CI)** for view behavior in #225; save-time refusal is **Blocked** — #155. |
| PRICE-004 | Resolve an old sale after the product and its applicable price-history row are Inactive. | Historical price remains available for reporting; new lines for an Inactive product remain disallowed. | **Passed (CI)** for historical view behavior in #225; new-line behavior is **Blocked** — #155. |
| TOTAL-001 | Verify a multi-line sale with applicable prices and different quantities. | Each line amount equals quantity × resolved price; sale total equals the active line amounts. | **Passed (CI)** in #225. |
| TOTAL-002 | Verify an inactive-only sale and a sale with an unresolved active line. | Inactive-only total is zero; unresolved active pricing makes the total NULL, not zero. | **Passed (CI)** in #225. |
| PRICE-005 | Submit zero, negative, excess-precision, and out-of-range values through Price History management. | Follow the supported RPC validation; do not inject a price through sale-line requests. | Price History input validation is covered by `web/lib/price-history.test.mjs`; sale-line price handling is **Blocked** — #155. |

## Execution record

| Check | Result |
| --- | --- |
| #225 `HOPE migrations / verify` | PASS, workflow run 47970395391; covered the existing historical-price, inactive-product/history, multiple-line, missing-price, and derived-total verification. |
| Added before/on/after date-boundary assertions | Pending CI; these assertions have not yet run against PostgreSQL. |
| Added zero/negative quantity assertions | Pending CI; these assertions have not yet run against PostgreSQL. |
| From `web/`: `node --test lib/price-history.test.mjs` | PASS, 16 tests, 0 failures; covers positive price, DECIMAL(10,2) validation, invalid zero price, and server-side API behavior. |
| Sales header and line-item UI/API end-to-end flows | Blocked; implementation and testable routes are not present (#154, #155). |

## Unresolved items and follow-up

- **Quantity NULL policy:** `SALESDETAIL.quantity` is nullable even though the
  column comment says quantity is positive and #155 requires a positive
  quantity. Keep missing quantity as a server-validation test; ask the
  developer/DBA whether a forward-only migration should also make the column
  `NOT NULL`. Do not infer this policy from the check constraint.
- **Product status:** the historical-price rule is specified by #140 and the
  new-line Active-product rule by #155; these are distinct cases, not a reason
  to fall back to another price.
- **Follow-up owner:** assignee of #179 to rerun blocked application cases when
  #154/#155 are available and capture results. File linked defect issues for
  any confirmed failures with steps, expected/actual results, build and
  environment details, and evidence.

No sales UI/API or live database environment was available for end-to-end
execution in this workspace. Do not mark the blocked cases as passed.
