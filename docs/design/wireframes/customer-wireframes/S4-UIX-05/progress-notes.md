# S4-UIX-05 Review Progress

## Completion status

- Stage 2 is complete. Customers, Products, Human Resources, Sales, Reports, User Management, and the separate Audit Viewer have been inventoried.
- The existing review package is untracked user work and is being reconciled, not treated as verified final output.
- Findings remain source-based unless a public browser capture or a specifically identified visual reference is cited.
- No production source was changed. No database query or GitHub write was made.

## Review snapshot

- Review dates: 2026-12-08 to 2026-12-09.
- Current branch: `task/S4-UIX-05]-Final_UI` at `26aba62`.
- Implementation baseline: refreshed `origin/main` at `6c51fe5`.
- Issue #172 remains open. PR #231 and PR #232 are merged and approved; PR #233 is open with changes requested; PR #236 is open awaiting review. Issue #143 remains open for DB Admin audit-query confirmation.

## Work completed

- Completed Stage 1 repository, branch, existing-artifact, Student Guide, and read-only GitHub status checks.
- Reviewed the Customers implementation and API on `origin/main`, the approved S2 Customer wireframe references, the Customer test plan, migration 025, and PRs #120 and #122.
- Customer observations: Address is required by the implementation/API but optional in the approved wireframe; the implemented list has no distinct payment-term filter; no separate Customer detail route/view was found; the soft-delete action is labeled “Delete” and uses `window.confirm()` rather than the designed deactivation dialog. Customer ID creation is capped at five characters in source while the wireframe specifies ten; the test plan also specifies five, so this needs traceability rather than an assumed defect.
- Payment terms are required by the approved migration/PR #122. The previous draft finding that grouped them with Address is inaccurate and must be narrowed during Stage 3.
- Static wireframe screenshots were visually reviewed as references. Customer browser behavior and application rendering were not tested.
- Reviewed the Product and Price History implementation on `origin/main`, approved S2-UIX-02 references and PR #124, the screen specification, and the Product/Price History test plan.
- Product observations: the list lacks the approved unit filter and separate Product detail/View screen; form/list labels use “Product Code”/“Description” while the approved reference uses “Product ID”/“Product name”; the Product list exposes current price without its effective date; Price History rows show Active/Inactive rather than the reference's Current/Historical/Future distinction.
- Customer, Product, and Price History destructive actions use browser `window.confirm()` prompts where the approved references show designed confirmation dialogs. Track this as a shared-pattern candidate to avoid duplicate findings.
- Product visual references were inspected, including desktop list/form/detail/Price History and mobile layouts. No live app or browser workflow was tested; the test plan records browser/manual CRUD execution as not run.
- Reconciled Department, Job, and Employee implementations/APIs on refreshed `origin/main`, approved S3-UIX-01–04 references and PRs #207–#211, the rights catalogue, and Job History visibility documentation.
- Latest HR source includes Department and Job CRUD and Employee create/edit, edit, status, and separation-date fields through the Employee route and detail route. Employee table source still labels separation date “Sep Date.”
- Employee status and stamp are source-filtered according to role: regular User responses are active-only and omit administrative status/stamp fields; Admin/Superadmin source paths include them. This is source-derived authorization-presentation evidence, not a live role test.
- No Employee profile or Job History UI/API was found. Approved visual references require `JOBHISTORY_VIEW` and a restricted state containing no history or salary values. No live access test was performed.
- Visually reviewed approved S3-UIX-04 desktop Department, Job, Employee, restricted Profile, and restricted Job History screenshots. No live app/browser or responsive implementation behavior was tested.
- Reviewed latest-main Sales and Payment/Balance scope against the S4-UIX-01 and S4-UIX-02 visual packages. Production source has no Sales or Payment/Balance route/component/API; these remain missing implementation findings with approved design references available.
- Reviewed the Reports/Audit branch proposal separately. The latest main has no report-specific route/component/API or Audit Viewer route/component/API. PR #233 is open with changes requested and must not be treated as an approved report/audit baseline.
- Reviewed User Management source and role gates on latest main. Admin and Superadmin can reach the directory; Employee/User role controls, rights management, and approval panels exist in source. Browser behavior, role restrictions, and sensitive account workflows remain untested.

## Environment and safety limits

- The local server at `http://localhost:3000` responded on 2026-12-09. Firefox headless captured only the public entry page before its client-side sign-in dialog appeared.
- The user reports being logged in as Superadmin. Orca's local computer-use runtime repeatedly returned `runtime_unavailable` (“This terminal could not connect to Orca”), so the authenticated window could not be inspected. No Admin, User, or blocked-account session was supplied.
- `web/.env.local` exists, but its contents were not read. The database target was not verified as disposable; no query or transaction was performed.
- Playwright is installed, but launching it with system Firefox failed. Firefox's headless screenshot option was used; no dependencies were installed.
- Earlier unit execution reported 77 passing and 19 failing tests due module-load errors from unavailable or incomplete dependencies. The suite was not rerun; those results are not a UI pass or a product defect.
- The current screenshots show the public entry page only; they do not substantiate behavior in authenticated modules.

## Remaining work

- Reconcile provisional findings against approved requirements and current issue/PR decisions, then update the report, inventory, traceability, issue map, methodology, and evidence notes in Stage 3.
- Complete Stage 4 link, finding-ID, priority, evidence, grammar, sensitivity, and scope checks.
- Authenticated role and browser verification remain unavailable unless an already-accessible, safe application session can be verified; do not start localhost or inspect `.env.local`.
