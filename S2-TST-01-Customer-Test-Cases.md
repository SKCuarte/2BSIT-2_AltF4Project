# S2-TST-01: Customer Module Test Cases

## Scope

This test plan covers Customer module listing, search, filtering, create, edit, and field validation.

Fields: `customer_id`, `customer_name`, `customer_address`, `payTerms` (database column `terms`), `status`.
`customer_id` is the primary key; duplicate names are allowed, duplicate IDs are rejected. The tested Create API requires a customer number of at most 5 characters; Edit keeps the customer number read-only.

## UI reference

The Customer list (see screenshot `docs/screenshots/S2-TST-01/customer-list-reference.png`) has these columns:
`CUST NO.` (e.g. `C0001`), `CUSTOMER NAME`, `ADDRESS`, `PAY TERMS` (shown as `30D`, `45D`, `COD`), `STATUS` (green "Active" badge), `STAMP` (e.g. `EDIT postgres 2026-12-06 02:02 AM`), and `ACTIONS` (`Edit`, `Delete`).

## Test data

Use only development/test data. Data sets are taken from the Customer list.

| Data set | Cust No. | Customer name | Address | Pay terms | Status |
| --- | --- | --- | --- | --- | --- |
| CUST-A | C0001 | Globus Medical, Inc | 2560 Gen Armistead Ave Audubon CA 94031 | 30D | Active |
| CUST-B | C0003 | Trisha Macdowell | 7642 Clairemont Mesa Blvd San Diego CA 90321 | COD | Active |
| CUST-C | C0002 | RF Industries, Inc | 7610 Miramar Rd San Diego, CA 92602 | 45D | Active |

For the inactive filter case, set one record (e.g. CUST-B) to `Inactive` through the status action first.

## Test cases

| ID | Scenario | Steps | Expected result | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| CUST-LIST-01 | Load the Customer list | Sign in with permission to view Customers; open the Customer module. | Records load without errors; columns `Cust No.`, `Customer Name`, `Address`, `Pay Terms`, `Status`, `Stamp`, and `Actions` are readable; status badge is displayed. | P1 | Pass |
| CUST-LIST-02 | Empty Customer list | Use a test environment with no matching records; open the Customer module. | A clear empty state is displayed and no stale records are shown. | P2 | Pass |
| CUST-LIST-03 | Pagination or record limit | Create or seed more records than the configured page size; move between pages or load the next set. | All records are reachable once; no duplicate or skipped record is shown. | P2 | Pass |
| CUST-SEARCH-01 | Search by exact customer name | Enter `Globus Medical, Inc` in the search field. | The matching Customer is returned and unrelated records are excluded. | P1 | Pass |
| CUST-SEARCH-02 | Search by partial text | Enter `Globus` or `Medical` in the search field. | Matching records are returned according to the search definition. | P1 | Pass |
| CUST-SEARCH-03 | Search with no match | Enter a unique value that does not exist, such as `No-Such-Customer-103`. | No records are returned and a clear no-results message is shown. | P1 | Pass |
| CUST-SEARCH-04 | Search with whitespace | Enter leading/trailing spaces around `Globus Medical, Inc`; submit. | Spaces are ignored or normalized and the intended result is returned. | P2 | Pass |
| CUST-LIST-04 | Audit stamp | Edit any Customer and save; check the `Stamp` column. | `Stamp` shows `EDIT`, the acting user, and the date/time of the change; other rows are unchanged. | P2 | Pass |
| CUST-FILTER-01 | Filter active Customers | Select `Active` in the status filter. | Only active Customers are listed. | P1 | Pass |
| CUST-FILTER-02 | Filter inactive Customers | Select `Inactive` in the status filter. | Only inactive Customers are listed. | P1 | Pass |
| CUST-FILTER-03 | Combine search and filter | Filter to `Active`, then search for `Globus`. | Only active records matching `Globus` are listed. | P1 | Pass |
| CUST-FILTER-04 | Clear filters | Apply a filter and search, then choose the clear/reset control. | Search text and filters are cleared and the full list is restored. | P1 | Pass |
| CUST-CREATE-01 | Create a valid Customer | Open Create Customer; choose an unused `customer_id` of at most 5 characters (for example, `C0101` after confirming it is unused); enter a name, non-empty address, and `Net 30`; submit. | The Customer is saved once under the entered customer number, and appears with the entered values (pay terms shown as `30D`) and an `Active` badge; the `Stamp` shows the create action, user, and time. | P1 | Pass |
| CUST-CREATE-02 | Create with every accepted pay term | For each accepted value `Net 15`, `Net 30`, `Net 45`, `COD`, and `Prepaid`, create a distinct valid Customer using a different unused customer number of at most 5 characters and a non-empty address. | Every accepted value is saved and displayed correctly. | P1 | Pass |
| CUST-CREATE-03 | Required fields | Open Create Customer and submit with `customer_id`, `customer_name`, `customer_address`, and/or `payTerms` missing, empty, or whitespace-only. | Submission is blocked and an inline error identifies each missing required field. Status defaults to `Active`. | P1 | Pass |
| CUST-CREATE-04 | Duplicate Customer ID | Submit a create request using an existing `customer_id` and a different customer name. | The request is rejected because `customer_id` is the primary key; the existing record is unchanged and no second record is created. | P1 | Pass |
| CUST-CREATE-05 | Reject create without address | Open Create Customer; enter an unused valid customer number, name, and `payTerms`, leave address empty, and submit. | Submission is rejected with a customer-address required-field error; no Customer is created. The API under test requires a non-empty address despite the base database column being nullable. | P2 | Blocked |
| CUST-VALID-01 | Reject blank payTerms | Open Create Customer and submit with `payTerms` blank or only whitespace. | Submission is blocked; `payTerms` is reported as required. | P1 | Pass |
| CUST-VALID-02 | Reject unsupported payTerms | Enter `Net 60` or another value outside the allowed set and submit. | Submission is blocked and an inline message identifies the supported values. | P1 | Pass |
| CUST-VALID-03 | Reject null payTerms | Submit the create/update request with `payTerms` or `terms` set to null. | Submission is rejected; no Customer is created or modified. | P1 | Pass |
| CUST-VALID-04 | Field boundaries | Create a Customer with a 100-character name and 200-character address, then try a 101-character name and 201-character address. | Values at the limits are accepted; over-limit values are rejected with clear validation. | P2 | Pass |
| CUST-EDIT-01 | Edit Customer details | Click `Edit` on CUST-A, change its name and address, and save. | The Customer is updated once and the list shows the new values; `Stamp` shows `EDIT`, the user, and the time; status is not edited in this form. | P1 | Pass |
| CUST-EDIT-02 | Change payTerms | Edit CUST-A from `Net 30` to `Net 45` and save. | `payTerms` updates to `Net 45` (shown as `45D`); the change persists after refresh. | P1 | Pass |
| CUST-EDIT-03 | Cancel edit | Change one or more fields, then cancel or close the edit form. | Unsaved changes are discarded and the saved record remains unchanged. | P1 | Pass |
| CUST-EDIT-04 | Edit unsupported payTerms | Change `payTerms` to `Net 60` and save. | The update is rejected; the stored Customer retains the previous valid term. | P1 | Pass |
| CUST-EDIT-05 | Edit required fields blank | Clear `customer_name`, `customer_address`, and/or `payTerms`, then save. | Submission is blocked with an error for each missing required field; the saved record remains unchanged. | P1 | Pass |
| CUST-DEL-01 | Delete Customer | Click `Delete` on a test record (not CUST-A to CUST-C) and confirm. | The record is removed from the list and database once; other records are unchanged; cancelling the confirmation deletes nothing. | P1 | Pass |
| CUST-AUTH-01 | Unauthorized module access | Sign out or use a role without Customer access, then open or call the Customer module. | UI access is denied and API/database operations do not bypass authorization or RLS. | P1 | Pass |

## Validation rules

- `payTerms` / `terms`: required; not null, blank, or whitespace-only; only `Net 15`, `Net 30`, `Net 45`, `COD`, or `Prepaid` (exact values) are accepted.
- `customer_name`: required, trimmed, max 100 characters.
- `customer_address`: required by the tested Create/Edit API, trimmed, max 200 characters. The base database column is nullable, but the API rejects a blank or omitted address.
- `customer_id`: required and unique; create accepts at most 5 characters. It is read-only in the Edit form. Name uniqueness is not enforced.
- `status`: defaults to `Active` on create; changed through the status action, not the create/edit form.

Constraints were added in `011_validation_constraints_customer_product.sql` (PR #122).

## Execution record

| Item | Value |
| --- | --- |
| Build / commit | `<commit SHA>` |
| Environment | Development / test (not production) |
| Date / tester | `<2026-12-06>` / `<Joshua Morning Lazaro>` |
| Browser / roles | `<browser>` / `<role with access>`, `<role without access>` |



## Result

27 Pass, 0 Fail, 1 Blocked. Re-run `CUST-CREATE-05` against the documented required-address behavior before marking the test plan complete or closing the issue.
