# Top Sales

**Purpose:** Rank transactions by calculated transaction total over an inclusive reporting period.

**Screen:** Reports → Top Sales. Right: REPORT_TOP_SALES (present in the canonical catalogue).

**Filters:** Start Date and End Date are inclusive. Top N has no default or maximum. Open task #158 requires positive N and rejects an invalid range; exact validation constraints remain unconfirmed.

**Metric and fields:** Open tasks #142/#158 specify descending transaction total. Sale ID/date come from SALES. Customer and salesperson labels join through SALES.customer_id and employee_id. Total is calculated from active line quantities multiplied by applicable sale-date prices, then summed per active sale.

**Calculation caution:** Inactive SALES and SALESDETAIL rows are excluded. Open task #140 says use the latest PRICEHIST row on or before sale_date, do not use today’s price, and expose missing prices rather than zeroing or dropping lines. Migration 026 filters current PRODUCT.status = Active; task #140 says a currently Inactive Product must not block historical calculation. Reconcile the mismatch. Deterministic tie-break fields remain unspecified.

**Illustration:** Fixture sales T-001 through T-003 produce sample values; inactive T-004 is excluded. These are illustrative calculated values, not stored SALES fields or a live query.

**Empty/output:** No-results state prompts date/N revision. Print/PDF retains filters, authorization, and the same calculated rows.

**Open decisions:** Confirm task baseline, Top N bounds/default, tie-break fields, timezone/date interpretation, and behavior for incomplete totals.
