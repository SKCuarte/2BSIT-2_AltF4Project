# Product Master List

**Purpose:** Read-only review of product identity, unit, and stored status.

**Screen:** Reports → Product Master List. The page displays its own right: REPORT_PRODUCT_MASTER_LIST (present in the canonical catalogue).

**Displayed fields:** Product ID from PRODUCT.product_id; Product Name from PRODUCT.product_name; Unit from PRODUCT.unit; Status from PRODUCT.status. All are stored fields. The fixture rows come from db/migrations/002_hope_sample_data.sql and are labeled illustrative.

**Filters:** No Product Master List filters are confirmed. The page does not add a category filter because PRODUCT has no category field. Generate report is a visual control only.

**Visibility:** The example shows an authorized Admin/Superadmin view with the Inactive P-004 row. The open S4-DEV-04 task says Users see Active records only. Report access and role-based visibility remain separate.

**Empty and output states:** The page has a no-results message and Print / Save as PDF actions. Print styles retain the active report and visible fields.

**Open decisions:** Confirm the report field list, current price inclusion, filters, sorting, and status/stamp visibility. Current price is omitted; the report spec does not confirm it. If added later, use an approved as-of date and the applicable PRICEHIST rule.
