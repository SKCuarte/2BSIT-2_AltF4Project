# Permission Matrix

Use the existing catalogue in `db/seeds/030_rights_catalogue.sql` and the source UIX handoffs. A visible or hidden control is not authorization: the production API/backend must enforce the same approved rule. The prototypes do not enforce access.

| Screen / Action | Existing permission or role rule | Restricted behavior in the reference | Source / approval status |
|---|---|---|---|
| Add Sale | `SALES_ADD` | Hide/disable the action when denied; no save is simulated | Existing catalogue code; runtime behavior not proven here |
| Edit Sale | `SALES_EDIT` | Hide/disable edit action independently | Existing catalogue code |
| Delete Sale | `SALES_DELETE` | Hide/disable delete action independently | Existing catalogue code |
| View Sales header | No `SALES_VIEW` code | Read-access behavior is unresolved; do not invent a right or infer it from another right | Catalogue gap; unresolved in S4-UIX-01 |
| View Sales Details | `SALESDETAIL_VIEW` | Withhold line details when denied | Existing catalogue code; separate from header access |
| Add Sales Detail | `SALESDETAIL_ADD` | Hide/disable Add Product when denied | Existing catalogue code; not implied by `SALES_ADD` |
| Edit Sales Detail | `SALESDETAIL_EDIT` | Hide/disable line edit when denied | Existing catalogue code; not implied by `SALES_EDIT` |
| Delete Sales Detail | `SALESDETAIL_DELETE` | Hide/disable line removal when denied | Existing catalogue code; not implied by `SALES_DELETE` |
| Payment entry and payment viewing | No payment-specific code found | Mark access mapping unresolved; do not reuse Sales rights | Catalogue gap in S4-UIX-02 |
| Payment edit/delete/reversal | No payment-specific code found | No action is enabled or assumed | Unresolved |
| Product Master List | `REPORT_PRODUCT_MASTER_LIST` | Restricted state contains no result rows | Defined in catalogue; report screens/APIs were not runtime-tested in cited S1-TST-04 scope |
| Active Employees | `REPORT_ACTIVE_EMPLOYEES` | Restricted state contains no employee rows | Defined in catalogue; implementation not proven |
| All Employees | `REPORT_ALL_EMPLOYEES` | Restricted state contains no employee rows | Defined in catalogue; implementation not proven |
| Employee Job History report | `REPORT_EMPLOYEE_JOB_HISTORY` | Without report right, withhold report data | Defined in catalogue; open task criteria remain subject to confirmation |
| Employee Job History salary | `JOBHISTORY_VIEW` **and** `REPORT_EMPLOYEE_JOB_HISTORY` | Without `JOBHISTORY_VIEW`, do not expose history details or salary in screen, print, or PDF state | Existing history right plus report right; keep checks distinct |
| Top Customers | `REPORT_TOP_CUSTOMERS` | Restricted state contains no rankings | Defined in catalogue; implementation not proven |
| Top Products | `REPORT_TOP_PRODUCTS` | Restricted state contains no rankings | Defined in catalogue; implementation not proven |
| Top Sales | `REPORT_TOP_SALES` | Restricted state contains no rankings | Defined in catalogue; implementation not proven |
| Audit Viewer | Eligible Superadmin rule from User Management docs; no audit permission code | Admin, User, and ineligible Superadmin states show no audit records or metadata | Separate role/account gate in source prototype; edge cases unresolved |

## Additional access notes

- No `SALES_VIEW` or payment-specific permission is introduced.
- A report right authorizes only that report. Job History salary visibility is separately gated.
- Report Print and Save as PDF must preserve the same authorization and field visibility as the on-screen result.
- The Audit Viewer is not an ordinary report and receives no invented permission code or export control.
- Exact navigation-link visibility versus a restricted destination is unresolved for some screens. Regardless of UI visibility, direct/API access must be checked server-side.
