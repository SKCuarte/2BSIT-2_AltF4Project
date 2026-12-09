# Source Observations

These notes map findings to inspected source and browser evidence. They identify the evidence method and avoid presenting source inspection as proof of rendered behavior.

| Finding | Source observation | Reference |
|---|---|---|
| UIX5-SAL-001 | The module route has explicit branches for Customer, Product, and Department. Other registered modules, including Sales, fall through to a permission-description placeholder that says module operations are not implemented. The sidebar links to modules when their access policy allows them. | web/app/dashboard/[module]/page.tsx:180–203; web/components/dashboard-sidebar.tsx:10–16, 42–64 |
| UIX5-REP-001 | Reports is registered as a module but has no report screen/API. It follows the same placeholder branch. The canonical report permissions exist in the rights seed. | web/app/dashboard/[module]/page.tsx:180–203; db/seeds/030_rights_catalogue.sql:37–43 |
| UIX5-HR-001 | The HR submodule list contains only Employees and Jobs. There is no Job History/profile UI or API in the reviewed application route tree. JOBHISTORY_VIEW exists in the canonical rights catalogue, and developer issues require it for reads. | web/lib/dashboard-policy.mjs:40–45; web/app/dashboard/[module]/page.tsx:141–148; db/seeds/030_rights_catalogue.sql:26–29; issues #151–#153 |
| UIX5-HR-002 | The Employee table labels the separation date column “Sep Date.” The canonical schema names it sep_date and explicitly distinguishes it from employee status. | web/components/employee-list.tsx:219–229; db/migrations/001_hope_base_structure.sql:34–41 |
| UIX5-CUS-001 | Customer Address is marked required in the form and has the HTML required attribute. The canonical base schema permits NULL for customer_address, while the approved Customer wireframe labels Address optional. Payment terms are required by the migration/approved PR and are not grouped into this unresolved mismatch. | web/components/customer-list.tsx:448–481; db/migrations/001_hope_base_structure.sql:62–73; migration 025 and PR #122 |
| UIX5-AUD-001 | No Audit Viewer route, UI component, or audit query API exists in the reviewed app route tree. Audit field definitions appear only in legacy SQL and a CI verification fixture; the DBA query issue requires confirmation before implementation. | web/app/dashboard; web/app/api; HopeDB_audit.sql.txt:1052–1061; db/verification/ci_professor_schema.sql:89–99; issue #143 |
| UIX5-SHARED-001 | The web README describes Customers, Products, and HR pages as placeholders and says User Management is the only functional business module, which conflicts with the source route/component inventory. Sales and Reports remain placeholders. | web/README.md:13–20; web/app/dashboard/[module]/page.tsx:114–179 |
| UIX5-SHARED-002 | The dashboard welcome heading reads “Welcome to Dashboard.” | web/app/dashboard/page.tsx:47–51 |
| UIX5-SHARED-003 | The public entry page footer renders `Â©` instead of `©`; the same text appears in source. | Browser capture: evidence/shared/UIX5-SHARED-003-copyright-encoding.png; web/components/landing-page.tsx:89–91 |

## Source-only behaviors observed

- Customer, Product, Department, Job, and Employee lists have source-level loading, error, and empty states. Browser appearance and transitions were not verified.
- Customer/Product/Employee/Job tables share a horizontally scrollable table wrapper. At widths below 700px the sidebar changes to horizontal navigation, and customer forms stack their fields. These are stylesheet rules, not viewport test results.
- The User Management route is role-gated to Admin and Superadmin in server page source. This does not establish live authorization behavior.
- The report rights verified in the canonical rights catalogue are REPORT_PRODUCT_MASTER_LIST, REPORT_ACTIVE_EMPLOYEES, REPORT_ALL_EMPLOYEES, REPORT_EMPLOYEE_JOB_HISTORY, REPORT_TOP_CUSTOMERS, REPORT_TOP_PRODUCTS, and REPORT_TOP_SALES.
- JOBHISTORY_VIEW remains separate from REPORT_EMPLOYEE_JOB_HISTORY. The production report screen is absent, so no salary state could be verified in the UI.
- The Audit Viewer does not exist, so no sensitive audit values were observed in application output.

## Browser observations: public entry page only

- Firefox headless loaded `http://localhost:3000/login` at 1440 × 900, 768 × 1024, and 390 × 844. The screenshots show the initial page before the client-side sign-in dialog appears; they are not authenticated module screenshots.
- The hero and card are side by side at tablet width and stacked at mobile width. The mobile card continues below the 844px viewport. No obvious horizontal clipping appears in these screenshots.
- The footer visibly contains `Â© 2026 Hope, Inc. All rights reserved.` at all three widths. This supports UIX5-SHARED-003.
- The floating Next.js development indicator appears at the lower-left of the captures. It is development tooling, not part of the ERP page design.
- The login form was not submitted. No database request or record route was deliberately accessed; the configured database target was not verified because `.env.local` was not read.
