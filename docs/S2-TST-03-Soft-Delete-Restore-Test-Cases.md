# S2-TST-03: Soft Delete and Restore Test Cases

## Objective

Verify Customer and Product soft-delete/restore behavior, including the guard against deactivating a Customer that has active Sales records.

## Behavior scope

- Customer deactivation is rejected when active Sales records reference it. The API returns a conflict response without exposing database details.
- Product deactivation is intentionally allowed when active Sales Detail or Price History rows exist. This is the established behavior in migrations `030_allow_product_soft_delete_with_children.sql` and `034_restore_customer_active_sales_guard.sql`; those children remain unchanged.
- Therefore, the issue's active-child blocking criterion applies to Customer/Sales. Blocking Product deactivation would contradict the current repository policy and requires a separate product behavior decision.

Run manual or database-mutation cases only against an isolated development/test database with disposable records. Do not run these cases against production.

## Test data and roles

- Use unique Customer numbers (up to 5 characters) and Product codes (up to 6 characters).
- For the Customer guard, create a test Customer with one active Sales record; use a separate Customer without active Sales for the successful transition.
- For Product behavior, use a test Product with active Sales Detail and Price History rows, then verify those rows remain unchanged after deactivation and restoration.
- Exercise delete permission with authorized roles; verify only Admin/Superadmin can restore.

## Test cases

| ID | Scenario | Steps | Expected result | Status |
| --- | --- | --- | --- | --- |
| CUST-SD-01 | Deactivate Customer without active Sales | Deactivate a test Customer with no active Sales. Check the active and inactive views. | `is_deleted` changes to true; trigger-managed status/audit fields update; the row leaves the active view and appears in inactive results. | Mocked API tests passed; live DB/browser run not performed |
| CUST-SD-02 | Block Customer with active Sales | Deactivate a Customer referenced by an active Sales record. | The database guard rejects the transition; API responds `409` with a safe message; Customer remains active. | Mocked route error-mapping test and migration contract test passed; live DB run not performed |
| CUST-SD-03 | Restore Customer | As Admin/Superadmin, restore an inactive Customer and check the active view. | `is_deleted` changes to false; trigger-managed fields update; the Customer is active again. | Mocked API tests passed; live DB/browser run not performed |
| CUST-SD-04 | Customer permissions | Try delete without `CUSTOMER/DELETE`; try restore as a regular User with that right. | Delete is denied without the right; restore is denied for non-admin roles; no unauthorized database mutation occurs. | Mocked authorization tests passed |
| PROD-SD-01 | Deactivate Product with active children | Deactivate a Product linked to active Sales Detail and Price History rows. | Product deactivation succeeds by design; linked rows remain present and unchanged. | Mocked RPC contract and migration policy tests passed; child-row persistence not verified against a live DB |
| PROD-SD-02 | Restore Product | As Admin/Superadmin, restore the inactive Product and inspect its linked rows. | Product returns to active status; linked rows remain intact. | Mocked RPC/authorization tests passed; live DB/browser run not performed |
| PROD-SD-03 | Product permissions and audit identity | Try unauthorized transitions and verify an authorized delete/restore uses the authenticated actor identity. | Unauthorized requests do not call the RPC; authorized transition calls include server-derived actor identity. | Mocked API tests passed; live DB audit values not verified |

## Execution record

Automated tests use mocked API/database clients except for source-level migration contract assertions. They do not prove that a live database transaction, trigger, audit stamp, or browser workflow works.

| Item | Result |
| --- | --- |
| Base commit | `d6189ec` (`main`, includes merged PR #210) |
| Execution date / runner | `2026-12-08` / local Windows Node.js 24.22.1 |
| Customer and Product transition tests | From `web/`: `node --test lib/customer-list.test.mjs lib/product-list.test.mjs` — PASS (38 tests, 0 failures; mocked API/database clients and migration contract assertions) |
| Targeted lint | From `web/`: `eslint lib/customer-list.test.mjs lib/product-list.test.mjs` — PASS |
| Merged migration CI | [HOPE migrations run #260](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47907113789) on `d6189ec` — PASS; this run did not execute live soft-delete/restore cases |
| Database mutation/trigger verification | Not run; no isolated development database was confirmed |
| Browser workflow | Not run; requires an isolated environment and disposable test records |

## Exit criteria

Run the database and browser cases against an isolated development environment, record the exact environment and results, resolve any failures, and obtain peer review and merge before closing issue #105.
