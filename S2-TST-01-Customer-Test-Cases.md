# S2-TST-01: Customer Module Test Cases

## Scope

This test plan covers Customer module listing, search, filtering, create, edit, and field validation.

Reference fields:

- `customerName` / `customer_name`
- `customerAddress` / `customer_address`
- `payTerms` / `terms`
- `status`

The database field name is `terms`. It maps to the Customer module UI field `payTerms`.

## Test data

Use only development/test data.

| Data set | Customer name | Address | Pay terms | Status |
| --- | --- | --- | --- | --- |
| CUST-A | Hope Retail | 100 Test Avenue | Net 30 | Active |
| CUST-B | Alpha Supply | 200 Validation Road | COD | Inactive |
| CUST-C | Beta Trading | 300 Example Street | Prepaid | Active |

## Test cases

| ID | Scenario | Steps | Expected result | Priority | Status |
| --- | --- | --- | --- | --- | --- |
| CUST-LIST-01 | Load the Customer list | Sign in with permission to view Customers; open the Customer module. | Customer records load without errors; columns are readable; active/inactive status is displayed. | P1 | Blocked |
| CUST-LIST-02 | Empty Customer list | Use a test environment with no matching records; open the Customer module. | A clear empty state is displayed and no stale records are shown. | P2 | Blocked |
| CUST-LIST-03 | Pagination or record limit | Create or seed more records than the configured page size; move between pages or load the next set. | All records are reachable once; no duplicate or skipped record is shown. | P2 | Blocked |
| CUST-SEARCH-01 | Search by exact customer name | Enter `Hope Retail` in the search field. | The matching Customer is returned and unrelated records are excluded. | P1 | Blocked |
| CUST-SEARCH-02 | Search by partial text | Enter `Retail` or `Hope` in the search field. | Matching records are returned according to the search definition. | P1 | Blocked |
| CUST-SEARCH-03 | Search with no match | Enter a unique value that does not exist, such as `No-Such-Customer-103`. | No records are returned and a clear no-results message is shown. | P1 | Blocked |
| CUST-SEARCH-04 | Search with whitespace | Enter leading/trailing spaces around `Hope Retail`; submit. | Spaces are ignored or normalized and the intended result is returned. | P2 | Blocked |
| CUST-FILTER-01 | Filter active Customers | Select `Active` in the status filter. | Only active Customers are listed. | P1 | Blocked |
| CUST-FILTER-02 | Filter inactive Customers | Select `Inactive` in the status filter. | Only inactive Customers are listed. | P1 | Blocked |
| CUST-FILTER-03 | Combine search and filter | Filter to `Active`, then search for `Hope`. | Only active records matching `Hope` are listed. | P1 | Blocked |
| CUST-FILTER-04 | Clear filters | Apply a filter and search, then choose the clear/reset control. | Search text and filters are cleared and the full list is restored. | P1 | Blocked |
| CUST-CREATE-01 | Create a valid Customer | Open Create Customer; enter CUST-A name, address, `Net 30`, and `Active`; submit. | Customer is saved once and appears in the list with the entered values. | P1 | Blocked |
| CUST-CREATE-02 | Create with every accepted pay term | For each accepted value `Net 15`, `Net 30`, `Net 45`, `COD`, and `Prepaid`, create a distinct valid Customer. | Every accepted value is saved and displayed correctly. | P1 | Blocked |
| CUST-CREATE-03 | Required fields | Open Create Customer and submit with name, address, pay terms, or status empty according to the field requirements. | Submission is blocked and an inline error identifies each missing required field. | P1 | Blocked |
| CUST-CREATE-04 | Duplicate Customer name | Create CUST-A, then create another Customer using the same name. | The product-defined duplicate rule is enforced; the record is not silently duplicated unless duplicates are intentionally allowed. | P2 | Blocked |
| CUST-VALID-01 | Reject blank payTerms | Open Create Customer and submit with `payTerms` blank or only whitespace. | Submission is blocked; `payTerms` is reported as required. | P1 | Blocked |
| CUST-VALID-02 | Reject unsupported payTerms | Enter `Net 60` or another value outside the allowed set and submit. | Submission is blocked and an inline message identifies the supported values. | P1 | Blocked |
| CUST-VALID-03 | Reject null payTerms | Submit the create/update request with `payTerms` or `terms` set to null. | Submission is rejected; no Customer is created or modified. | P1 | Blocked |
| CUST-VALID-04 | Field boundaries | Enter values at or above the product-defined field length limits for name and address. | Values within limits are accepted; values over limits are rejected with clear validation. | P2 | Blocked |
| CUST-EDIT-01 | Edit Customer details | Open CUST-A, change address and status, and save. | The Customer is updated once and the list/detail view shows the new values. | P1 | Blocked |
| CUST-EDIT-02 | Change payTerms | Edit CUST-A from `Net 30` to `Net 45` and save. | `payTerms` updates to `Net 45`; the change persists after refresh. | P1 | Blocked |
| CUST-EDIT-03 | Cancel edit | Change one or more fields, then cancel or close the edit form. | Unsaved changes are discarded and the saved record remains unchanged. | P1 | Blocked |
| CUST-EDIT-04 | Edit unsupported payTerms | Change `payTerms` to `Net 60` and save. | The update is rejected; the stored Customer retains the previous valid term. | P1 | Blocked |
| CUST-EDIT-05 | Edit required fields blank | Clear a required field and save. | Submission is blocked and no partial update is stored. | P1 | Blocked |
| CUST-AUTH-01 | Unauthorized module access | Sign out or use a role without Customer access, then open or call the Customer module. | UI access is denied and API/database operations do not bypass authorization or RLS. | P1 | Blocked |

## Validation rules

The `payTerms` / `terms` field:

- Is required and must not be blank.
- Does not accept null.
- Accepts only `Net 15`, `Net 30`, `Net 45`, `COD`, or `Prepaid`.
- Must remain valid after create and edit operations.
- Must not store partial, whitespace-padded, or unsupported values unless the product intentionally normalizes them before storage.

## Execution instructions

1. Use a configured development/test environment and test data.
2. Test with a browser and, where available, inspect network/API and database results.
3. Repeat every case through the actual UI/API after Customer module PRs merge.
4. Record the build/commit, environment, date, tester, browser, and user role.
5. Replace `Blocked` with `Pass` or `Fail` and record a defect for every failure.
6. Retest failed cases after fixes and update the final status.

Do not test against production.

## Execution evidence

Execution evidence must be recorded after the Customer implementation PR is merged.

- Screenshot directory: `docs/screenshots/S2-TST-01/`
- Screenshot names: `<TEST-ID>-before.png`, `<TEST-ID>-after.png`
- Logs: attach relevant application, API, or database logs to the related defect or PR
- Sensitivity: do not attach credentials, personal data, or production records

## Execution status

- Customer test cases: documented.
- Manual/UI/API execution: **Blocked** because the Customer module implementation and routes are not present on the checked-out branch.
- Automated execution: **Blocked** until the implementation exposes stable UI selectors or API contracts.
- The test plan must be updated from `Blocked` to `Pass` or `Fail` after merge and execution.
