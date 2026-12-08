# S2-TST-02: Product and Price History Test Cases

## Objective

Verify Product create, read, update, and soft-delete/restore workflows; Product unit validation; multi-date Price History behavior; and effective current-price resolution.

## Implementation status and scope

- Product list, create/edit, and soft-delete/restore are merged in PRs [#204](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/204), [#205](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/205), and [#206](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/206).
- The as-of database query is merged in [#121](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/121).
- Price History CRUD and its UI/API are merged in [#210](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/210), included in base commit `d6189ec`.

Run manual and SQL mutation cases only against an isolated development/test database with disposable records. Do not run these cases against production.

## Test data and rules

Use a unique Product Code of at most 6 characters and a description of at most 30 characters. Confirm the Product Code is unused before starting. Allowed Product units are `pc`, `ea`, `mtr`, `pkg`, `ltr`, `pcs`, `pair`, `can`, and `meter`.

For Price History, create a disposable Product and use distinct effective dates. The database key is one row per Product and effective date. Prices must be greater than zero and have at most two decimal places. Current price is the newest non-deleted price effective on or before the date being tested; a future-dated price must not be used early.

## Test cases

| ID | Scenario | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| PROD-CRUD-01 | Create a valid Product | As a role with Product Add permission, create a Product using a unique code, description, and allowed unit. | One Product is created and appears in the list with the submitted values. | Automated API coverage passed; browser/manual run not performed |
| PROD-CRUD-02 | Reject invalid Product units | Attempt creation with a blank unit and with an unsupported unit such as `box`; also try a direct API request. | The request is rejected and no Product is created. | Automated API coverage passed; browser/manual run not performed |
| PROD-CRUD-03 | Reject duplicate Product Code | Create a Product, then submit another create request with the same code and different details. | The duplicate is rejected; the original Product remains unchanged. | Automated API coverage passed; browser/manual run not performed |
| PROD-CRUD-04 | Edit Product details | Edit the description and unit of an existing Product. Attempt to change its code. | Description and unit update on the same record; Product Code remains unchanged in the edit flow. | Automated API coverage passed; browser/manual run not performed |
| PROD-CRUD-05 | Soft-delete and restore | As Admin/Superadmin, soft-delete a test Product, verify it is absent from Active and present in Inactive, then restore it. | The Product is not physically deleted; restoring returns it to Active with its related records intact. | Automated API coverage passed; browser/manual run not performed |
| PROD-CRUD-06 | Enforce Product permissions | Repeat create, edit, delete, and restore requests as unauthenticated and insufficiently authorized roles. | Each operation is denied server-side; Product data remains unchanged. | Automated authorization coverage passed; browser/manual run not performed |
| PRICE-CRUD-01 | Add multiple effective-dated prices | Add three prices for one test Product on distinct past, current, and future dates. | All three rows are stored once and displayed with the matching dates and amounts. | Add API test passed; list fixture covers two dates; actual multi-date persistence/browser test not run |
| PRICE-CRUD-02 | Reject duplicate effective date | Add another Price History row for the same Product and effective date. | The duplicate is rejected and the existing row is unchanged. | Duplicate-conflict API test passed with mocked RPC |
| PRICE-CRUD-03 | Validate price values | Try zero, negative, missing, over-precision, and out-of-range amounts. | Invalid amounts are rejected; no invalid row is stored. | Input-validation API test passed; live DB constraint test not run |
| PRICE-CRUD-04 | Edit date and amount atomically | Change an existing row's effective date and amount. Repeat with a target date already used by that Product. | A valid change updates one row; a conflicting date is rejected without a partial update or loss of the original row. | Edit API/RPC contract tests passed with mocked RPC; live DB atomicity not tested |
| PRICE-CRUD-05 | Delete and restore a price row | Soft-delete a test Price History row, then restore it as Admin/Superadmin. Attempt restore as an ordinary User. | Delete preserves the row; only permitted roles can restore it; audit information is retained. | Delete/restore API and authorization tests passed with mocked RPC; live DB/audit not tested |
| PRICE-ASOF-01 | No price before the first effective date | Resolve the price for a date earlier than every row for a Product. | No current price is returned. | Product API unit coverage passed; database verification not run |
| PRICE-ASOF-02 | Exact effective date | Resolve the price on a date that has a row. | The price for that exact date is returned. | Database verification not run |
| PRICE-ASOF-03 | Between effective dates | Resolve the price after one row and before the next row. | The latest price effective on or before the target date is returned. | Product API unit coverage passed; database verification not run |
| PRICE-ASOF-04 | Exclude future price | Add a future-dated price and resolve the current Product price before that date. | The future price is not displayed as current; the latest eligible prior price is displayed instead. | Product API unit coverage passed |
| PRICE-ASOF-05 | Product list current-price display | View a Product with eligible price history, one with no eligible history, and an Inactive Product with eligible history as an Admin. | The latest eligible price is shown; no eligible price displays as `—`; role-appropriate Product status is preserved. | Product API unit coverage passed; browser/manual run not performed |

## Execution record

The focused automated test run uses mocked API/database clients; no live database or browser was used.

| Item | Result |
| --- | --- |
| Base commit | `d6189ec` (`main`, includes merged PR #210) |
| Execution date / runner | `2026-12-08` / local Windows Node.js 24.22.1 |
| Environment | Local automated tests; no production data used |
| Product and Price History API/current-price automated tests | From `web/`: `node --test lib/product-list.test.mjs lib/price-history.test.mjs` — PASS (29 tests, 0 failures; mocked API/database clients) |
| Targeted lint | From `web/`: `eslint lib/product-list.test.mjs lib/price-history.test.mjs` — PASS |
| Merged migration CI | [HOPE migrations run #260](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47907113789) on `d6189ec` — PASS |
| Database as-of verification | `db/verification/price_as_of_verification.sql` — not run; requires an isolated development database |
| Browser/manual CRUD execution | Not run; execute in an isolated development environment with disposable records and test roles |

## Exit criteria

Run database verification against the isolated development schema, perform the browser cases with disposable data and authorized test roles, record the commit/environment/date and actual results, and report any failures before closing issue #104.
