# Unresolved Report and Audit Requirements

This list separates requirements stated in open Sprint 4 tasks from decisions that still need owner or DB Admin confirmation. No unresolved item is silently resolved by the prototype.

## Report requirements

1. **Product Master List fields:** What is the approved field list? The wireframe shows Product ID, Product Name, Unit, and Status from PRODUCT; the Student Guide was not found.
2. **Current unit price:** Should current unit price appear? If yes, what as-of date and current-price status rule apply?
3. **Product filters:** Which filters are approved? No product category exists in the current PRODUCT schema.
4. **Active Employees meaning:** Open task #157 says filter by EMPLOYEE.status = Active, not sep_date. Confirm this remains the approved interpretation and whether any other employee eligibility rule applies.
5. **All Employees inclusion:** Open tasks say include Active and Inactive employee records for authorized Admin/Superadmin viewers, while Users see Active only. Confirm these are the intended report audiences.
6. **Employee filters:** Which filters are approved for Active Employees and All Employees? None are shown.
7. **Job History access interaction:** Open task #157 requires REPORT_EMPLOYEE_JOB_HISTORY and JOBHISTORY_VIEW. Confirm this is the final access rule and that both checks apply before data retrieval.
8. **Salary audience:** Which roles may view salary when both required rights are effective?
9. **Salary in report:** Should salary appear in Employee Job History at all? The DB task lists salary as a query field and the Developer task gates it behind both rights.
10. **Top Customers metric:** Open tasks #142/#158 specify total sales value. Confirm those open task criteria remain the implementation baseline.
11. **Top Products metric:** Open tasks #142/#158 specify quantity sold. Confirm those open task criteria remain the implementation baseline.
12. **Top Sales metric:** Open tasks #142/#158 specify transaction total. Confirm those open task criteria remain the implementation baseline.
13. **Top N limits:** A positive N is specified. What exact minimum, maximum, default, integer rule, and validation message should be used?
14. **Tie handling:** Deterministic tie-breaking is required, but which field(s) break ties for each Top report?
15. **Top report date defaults:** Should the date range be blank, or should an approved default period be selected?
16. **No-results behavior:** The prototypes show a helpful empty state and a way back to results or criteria. Confirm whether any report requires a different empty-state action or copy.
17. **Product report status/stamp visibility:** Confirm whether Product Master List has status/stamp fields for all report viewers and whether inactive Product rows are limited to Admin/Superadmin.
18. **Employee field visibility:** Confirm whether status and stamp appear to Admin/Superadmin only and whether Regular Users can access each report through an assigned report right.
19. **Employee Job History filters/order:** Is an Employee ID or date filter supported? Should records sort newest-first by effective_date, as the existing Job Timeline does?
20. **Historical price mismatch:** Migration 026’s get_product_price_as_of helper filters current PRODUCT.status = Active. Open task #140 says an Inactive current Product must not prevent historical sale price calculation. Which rule should the report query follow?
21. **Missing historical price:** Open task #140 says a missing price must remain visible and not be treated as zero or silently omitted. What should Top Customers and Top Sales show when a sale total is incomplete?
22. **Top Products units:** The metric is quantity sold, but products use unlike units. Is numeric quantity ranking across unit types acceptable without normalization?
23. **Top report date controls:** Are both date fields required? What timezone and date boundary behavior applies beyond the inclusive dates specified in open task #158?
24. **Field formatting:** Confirm currency symbol/precision, employee-name formatting, and whether report output should include a summary. No unsupported summary cards or timestamps are added.

## Audit viewer requirements

The current prototype uses a generic "Audit record fields" table heading with "Awaiting DB Admin confirmation" and a provisional-status annotation. It does not render candidate database field names as columns. This is a temporary presentation state, not a schema decision.

25. **Approved schema:** Which audit schema definition is approved by the DB Admin for the Development environment?
26. **Exact fields and types:** What exact audit-log fields and data types are confirmed?
27. **Display allowlist:** Which audit fields may be shown to eligible Superadmins?
28. **Old/new JSON safety:** Which fields in old_values/new_values must be excluded or redacted, and what field-level redaction rule is approved?
29. **Approved filters:** Which audit filters are supported by confirmed fields and query behavior?
30. **Actor filter:** Is filtering by actor supported, and what identity does the actor field represent?
31. **Affected table filter:** Is filtering by affected table supported, and what table values are allowed?
32. **Action filter:** Is filtering by action type supported, and what exact action values exist?
33. **Date-range filter:** Is inclusive date-range filtering supported, and what timezone applies?
34. **Record-key filter:** Is record-key filtering supported? Open task #143 does not list it, though the CI schema contains a candidate record_key.
35. **Details view:** May any before/after detail view be expanded after safe-field approval?
36. **Pagination:** Should audit records be paginated? What page size and boundary rules are approved?
37. **Eligibility edge cases:** How are Pending, Inactive, blocked, or inactive-role Superadmin accounts handled?
38. **Output:** Are print or export controls permitted for audit records, or should the viewer remain on-screen only? This wireframe omits them.

## Reference gaps

- The Hope ERP Student Guide is not checked into the repository or the reviewed Sprint 4 output folder.
- Open developer/database issue text provides current task criteria but does not prove that the behavior is implemented or tested.
- No DB Admin approval for the full audit viewer schema, filters, ordering, pagination, or safe field allowlist was found. The Task 7 approval package confirms only audit identity generation. Issue #143 remains open.
- The report rights are present in the canonical catalogue, but S1-TST-04 says report screens and APIs were not runtime-tested in its scope.