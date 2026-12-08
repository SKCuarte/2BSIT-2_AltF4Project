# Sales Permission Annotations

These are the existing rights in `db/seeds/030_rights_catalogue.sql`. The prototype introduces no permission codes and treats header and detail actions separately.

| Action | Existing permission | Interface treatment when not authorized |
| --- | --- | --- |
| Add/save a sale | `SALES_ADD` | Hide the New Sale/add action and reject unauthorized submission on the server. |
| Edit a sale header | `SALES_EDIT` | Hide header edit controls; do not infer permission from `SALESDETAIL_EDIT`. |
| Delete a sale | `SALES_DELETE` | Hide the action; the exact operation and resulting status require confirmation. |
| View sale details | `SALESDETAIL_VIEW` | Do not render line-item values when access is denied. |
| Add a sale detail | `SALESDETAIL_ADD` | Hide Add Product independently of `SALES_ADD`. |
| Edit a sale detail | `SALESDETAIL_EDIT` | Hide line edit controls independently of `SALES_EDIT`. |
| Delete a sale detail | `SALESDETAIL_DELETE` | Hide removal controls; the saved-row operation requires confirmation. |

## Read-access gap

The catalogue has no `SALES_VIEW` permission. The policy for viewing sales headers and lists must be confirmed; do not infer it from a role, add/edit permission, or detail-view right. The relationship between header visibility and `SALESDETAIL_VIEW` also needs an explicit rule.

The screens document expected control visibility, not complete access control. Backend authorization must check each applicable right on every relevant request. `SALES_ADD` does not grant `SALESDETAIL_ADD`; `SALES_EDIT` does not grant `SALESDETAIL_EDIT`; and `SALES_DELETE` does not grant `SALESDETAIL_DELETE`.

Screen 10 shows restricted examples for all seven rights. Screen 01 and the unresolved-requirements document call out the completion-path question when a user may add a header but cannot add its details.
