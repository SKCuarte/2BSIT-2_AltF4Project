# S2-TST-04: Customer and Product Permission Matrix

## Objective

Verify that Admin, Superadmin, and restricted User accounts receive only their intended Customer, Product, and Price History access in the module page, action controls, and API routes.

## Permission rules

There is no standalone `VIEW` right in the current catalogue. A User can view a module when they have at least one active right in that module; a User with no active rights for the module is denied. Price History belongs to the Product module, so its list access follows Product module access.

Admin and Superadmin receive active catalogue rights implicitly. Customer and Product restore operations are administrator-only and are not granted by the corresponding User `DELETE` right.

| Capability | Superadmin | Admin | Restricted User |
| --- | --- | --- | --- |
| View Customers | Allowed implicitly | Allowed implicitly | Allowed with any active Customer action right; denied with none |
| Add Customer | Allowed implicitly | Allowed implicitly | Only with `CUSTOMER_ADD` |
| Edit Customer | Allowed implicitly | Allowed implicitly | Only with `CUSTOMER_EDIT` |
| Delete Customer | Allowed implicitly | Allowed implicitly | Only with `CUSTOMER_DELETE` |
| Restore Customer | Allowed | Allowed | Denied, including when `CUSTOMER_DELETE` is assigned |
| View Products and Price History | Allowed implicitly | Allowed implicitly | Allowed with any active Product or Price History action right; denied with none |
| Add Product | Allowed implicitly | Allowed implicitly | Only with `PRODUCT_ADD` |
| Edit Product | Allowed implicitly | Allowed implicitly | Only with `PRODUCT_EDIT` |
| Delete Product | Allowed implicitly | Allowed implicitly | Only with `PRODUCT_DELETE` |
| Add Price History | Allowed implicitly | Allowed implicitly | Only with `PRICE_ADD` |
| Edit Price History | Allowed implicitly | Allowed implicitly | Only with `PRICE_EDIT` |
| Delete Price History | Allowed implicitly | Allowed implicitly | Only with `PRICE_DELETE` |
| Restore Product or Price History | Allowed | Allowed | Denied, including when the matching `DELETE` right is assigned |

## Automated coverage

| Scenario | Verification |
| --- | --- |
| Restricted User action isolation | Each individual Customer, Product, and Price History right grants only its matching server-side action; other actions are forbidden. |
| Customer API writes | POST, PUT, and DELETE return success only for the matching User right; denied requests make no database calls. |
| Module-level View | Any active right in Customer or Product permits module-level access; no rights denies it. Price History reads use Product access. |
| Module page permission mapping | Each restricted User right maps to only its matching action prop; a User with no rights is redirected. Admin and Superadmin receive all relevant action and restore props. |
| Action control visibility | Customer, Product, and Price History UI controls are hidden unless the matching action is allowed. Restore controls remain unavailable to restricted Users. |
| Other API coverage | Existing Product and Price History route tests verify per-action authorization, while proxy tests verify authenticated role/grant handling and administrator-only restore. |

## Execution record

Automated tests use mocked authentication and database clients. They do not prove live Supabase RLS, database trigger/audit behavior, or a complete browser workflow.

| Item | Result |
| --- | --- |
| Base commit | `433b454` (`main`, includes merged PR #214) |
| Automated test command | From `web/`: `node --test lib\authorization-routes.test.mjs lib\customer-list.test.mjs lib\product-list.test.mjs lib\price-history.test.mjs lib\dashboard-policy.test.mjs` — PASS (157 tests, 0 failures; mocked clients) |
| Targeted lint | From `web/`: `npm.cmd run lint -- lib\authorization-routes.test.mjs lib\customer-list.test.mjs lib\product-list.test.mjs lib\price-history.test.mjs` — PASS |
| Live test accounts / Supabase verification | Not run |
| Browser verification | Not run |

## Exit criteria

Review the matrix and automated results with a peer. If live database or browser verification is required by the issue owner, run it against an isolated development environment with disposable records and record the results before closing the issue.
