# Top Customers

**Purpose:** Rank customers by total sales value over an inclusive date range.

**Screen:** Reports → Top Customers. Right: REPORT_TOP_CUSTOMERS (present in the canonical catalogue).

**Filters:** Start Date and End Date are inclusive. Top N has no default or maximum. Open task #158 requires positive N and rejects start dates after end dates; exact limit and integer validation rules remain unconfirmed.

**Metric and fields:** Open tasks #142/#158 specify descending total sales value. Customer ID/name come from CUSTOMER.customer_id/customer_name. Total is calculated from active SALES, active SALESDETAIL rows, and applicable sale-date prices from PRICEHIST. No total is stored on SALES.

**Calculation caution:** Open task #140 requires the latest price effective on or before sale_date and says missing prices must not be treated as zero or silently omitted. Migration 026 filters by current PRODUCT.status = Active, while #140 says a currently Inactive Product must not block a historical sale calculation. Reconcile before implementation.

**Illustration:** Fixture outputs are explicitly illustrative. They use a sample period derived from fixture dates, not a default filter. Tie-break fields are not defined though the open task requires deterministic ties.

**Empty/output:** No-results state prompts date/N revision. Print/PDF retains selected period, Top N, authorization, and data visibility.

**Open decisions:** Confirm task baseline, Top N bounds/default, tie-breaking, missing-price behavior, and inactive customer visibility.
