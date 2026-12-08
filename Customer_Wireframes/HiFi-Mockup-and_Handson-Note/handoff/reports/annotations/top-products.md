# Top Products

**Purpose:** Rank products by quantity sold over an inclusive reporting period.

**Screen:** Reports → Top Products. Right: REPORT_TOP_PRODUCTS (present in the canonical catalogue).

**Filters:** Start Date and End Date are inclusive. Top N has no default or maximum. Open task #158 requires positive N and rejects an invalid date range; precise validation constraints remain unconfirmed.

**Metric and fields:** Open tasks #142/#158 specify descending quantity sold. Product ID, name, and unit come from PRODUCT; quantity is calculated as the sum of active SALESDETAIL.quantity rows attached to active SALES in the date range.

**Illustration:** Checked-in fixture rows are used for the sample output. The quantity is shown beside the stored unit; the task does not define conversion across products with different units. The sample is not live data or a default Top N selection. Deterministic ties are required, but tie-break fields are unspecified.

**Empty/output:** No-results state prompts date/N revision. Print/PDF retains filters and authorization visibility.

**Open decisions:** Confirm task baseline, Top N bounds/default, tie-break fields, and whether ranking quantities across unlike units is acceptable.
