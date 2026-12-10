# Review Methodology

## Repository and review date

- Repository: `SKCuarte/2BSIT-2_AltF4Project`.
- Review dates: 2026-12-08 to 2026-12-09.
- Current branch: `task/S4-UIX-05]-Final_UI`, HEAD `26aba6297bf9e892d1ad307909b6cbfa143b94d0`.
- Implementation baseline: refreshed `origin/main` at `6c51fe58224032ada17dd318744fe80914ef9f3d`. The current review branch is not a production implementation baseline and contains separate review artifacts.
- PR #230 is merged and approved for its Employee List scope. PR #231 and PR #232 are merged and approved. PR #233 is open with changes requested, PR #236 is open awaiting review, and issue #143 remains open for DB Admin confirmation.

## Sources inspected

- Routes and components: `web/app/dashboard/[module]/page.tsx`, dashboard pages, sidebar, Customer and Product lists, Price History, Department and Job lists, Employee list, User Management, Rights Management, and Superadmin approval components.
- Module/API inventory: `web/app/dashboard`, `web/app/api`, `web/components`, and `web/lib`.
- Schema and rights: `db/migrations/001_hope_base_structure.sql`, `db/migrations/003_user_management.sql`, `db/seeds/030_rights_catalogue.sql`, and verification references.
- Audit references: `HopeDB_audit.sql.txt`, `db/verification/ci_professor_schema.sql`, `db/verification/hope_source_differences.md`, migration documentation, and issue #143.
- Permission evidence: `docs/testing/S1/S1-TST-04-Permission-Matrix.md` and `docs/testing/S2/S2-TST-04-Permission-Matrix.md`. Their historical scope limits are preserved.
- Design references: Hope design-system documentation, `docs/design/mockups/s1-uix-04/Hi-Fi_mockup.md`, historical S3 usability artifacts, and local Sprint 4 design files.
- Student Guide discovery: repository and project-document searches for Student Guide, ERP Guide, User Guide, and equivalent names. No current ERP Student Guide was found; an unrelated JavaScript lesson PDF was excluded.
- GitHub: issues #143, #146–#155, #157–#160, and #168–#172; PR #230, PR #231, PR #232, PR #233, PR #236, and PR #237. Access was read-only.

## Application startup and tools

- `web/package.json` identifies Next.js and the `npm run dev` development script.
- The app was unavailable during the initial source review because the local Next.js package could not be resolved. On 2026-12-09, the user's local server responded at `http://localhost:3000`; the reviewer did not start or rebuild it.
- Firefox 161 headless was used for command-line screenshots. The Playwright package is present, but its browser launch with the system Firefox failed; no dependency was installed.
- `web/.env.local` exists. Its contents were not read. The database target and whether it is disposable were not verified, so no database query or transaction was attempted.
- The user reports being logged in as Superadmin. The local browser session could not be inspected because Orca's local computer-use runtime repeatedly returned `runtime_unavailable` with “This terminal could not connect to Orca.” No Admin, User, or blocked/inactive session was supplied.
- GitHub reads used the connected read-only tools. No issue, PR, review, or repository setting was changed.

## Browser, role, and responsive method

Firefox loaded only the public `/login` page at 1440 × 900, 768 × 1024, and 390 × 844. The saved screenshots show the initial render before the client-side sign-in dialog appears. This captures public-page layout and text only; it does not verify an authenticated module. The user reports an authenticated Superadmin session, but the local computer-use runtime could not connect to inspect the window. No Admin or User session was supplied. No form was submitted, no protected route was opened, and no permission restriction was bypassed. Source inspection confirms the sign-in POST handler runs only on form submission; it was not triggered. No database query was issued.

The screenshots show the public hero and card side by side at tablet width and stacked at mobile width. The mobile card continues below the captured viewport. The malformed footer copyright text is visible at all three widths. A Next.js development indicator appears at the lower-left; it is not application chrome. No ERP module screen, table, dialog, or role-dependent state was rendered at the requested widths.

## Accessibility method

Source inspection considered input labels, table headers, status roles, and visible focus rules where available. No keyboard-only session, screen reader, contrast measurement, axe-core run, or accessibility browser audit was performed. Source attributes do not establish assistive-technology behavior.

## Evidence capture

Genuine Firefox headless screenshots are stored under `evidence/shared/`. The desktop finding capture is associated with UIX5-SHARED-003; desktop, tablet, and mobile reference files show the same public initial-render state. No test account, transaction, or record data appears in evidence. Existing mockups were not presented as implementation screenshots.

## Automated checks and limitations

An earlier environment pass reported 77 passing and 19 failing web unit tests; the failures were module-load errors from unavailable or incomplete dependencies. These results are not treated as a successful UI test or a product defect. The suite was not rerun in this review continuation.

Historical permission matrices do not prove a current report/module runtime matrix. PR #230 provides an approved prior UI check for the Employee List scope; it was not repeated here.

## Scope exclusions

- No production behavior, UI, API, authorization policy, database object, configuration, or documentation outside the review output was changed.
- No business transaction, audit query, permission change, or user-management action was performed.
- No unsupported role, report, salary, sales calculation, or audit-schema expectation was inferred.
- Findings describe source gaps, public-page observations, or unresolved requirements; this is not a security audit.
