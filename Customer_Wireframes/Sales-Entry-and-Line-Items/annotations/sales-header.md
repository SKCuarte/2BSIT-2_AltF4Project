# Sales Header Annotation

## Fields

| UI label | Database source | Wireframe treatment |
| --- | --- | --- |
| Sale ID | `SALES.sale_id` — `VARCHAR(8)`, primary key | Read-only. The new-sale placeholder says that assignment timing is proposed and the format/mechanism need confirmation. It does not show a sequence or promise a particular value. |
| Sale Date | `SALES.sale_date` — `DATE` | Editable date. It is the as-of date used by the applicable-price rule. The schema allows null, but the approved save requirement is not confirmed; the validation example marks this distinction. |
| Customer | `SALES.customer_id` → `CUSTOMER.customer_id` | Selection control with ID and name. The selected sample record is Active. Search flow and inactive-customer eligibility remain unresolved. |
| Salesperson / Employee | `SALES.employee_id` → `EMPLOYEE.employee_id` | Selection control with ID and name. The selected sample employee is Active. Requiredness and selection policy remain unresolved. |

`SALES.status` and `SALES.stamp` are schema-managed metadata in this reference. They are not presented as user-editable sales fields. No draft status is introduced.

## Presentation and behavior

- Screens 01 and 02 separate header fields from the associated line-item section. Screens 04–06 show the header in the context of existing example records.
- The sale ID stays read-only. Seeded IDs such as `T-001` are sample data, not evidence of the new-ID format or generator.
- Screen 01 displays the empty state and a calculated $0.00 sum of zero displayed line amounts. Whether that header can be saved is unresolved; Save is visibly disabled in this illustration and does not establish the approved workflow.
- Sample customer and employee choices are Active records. Their Active status is descriptive sample data, not an approved eligibility filter.
- Currency uses the dollar-sign convention in neighboring wireframes. The Sales tables do not define a currency column.

## Actions and permissions

- Add/save a sale header: `SALES_ADD`.
- Edit a saved sale header: `SALES_EDIT`.
- Delete or change the status of a sale: `SALES_DELETE`; the approved operation is unresolved.
- The catalogue has no `SALES_VIEW` right. Header/list read access must be confirmed and cannot be inferred from another right.

See [`permissions.md`](permissions.md) and [unresolved sales requirements](../handoff/unresolved-sales-requirements.md) for the access gap, selector policy, and header workflow questions.
