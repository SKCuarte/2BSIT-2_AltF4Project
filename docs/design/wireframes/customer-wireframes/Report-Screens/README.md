# S4-UIX-03 — Reports and Audit Viewer Wireframes

Editable, standalone HTML and CSS design references for the seven Hope, Inc. reports and a separate, read-only Audit Log viewer for eligible Superadmins.

## Preview

Open [wireframes/reports.html](wireframes/reports.html) to switch among the seven report screens. Each report includes an authorized sample state, a no-results state, and a report-specific denied state. Employee Job History also includes a report-only/no-JOBHISTORY_VIEW state.

Open [wireframes/audit-viewer.html](wireframes/audit-viewer.html) for the separate Audit Log screen and its eligible Superadmin, Admin, Regular User, and ineligible Superadmin states. Candidate schema fields are not presented as table headings: the audit table uses a generic provisional placeholder, and its proposed filters remain disabled.

The prototypes use local HTML, CSS, and small JavaScript state switches. No server, package install, external asset, API, database, or build step is required. Print and Save as PDF open the browser print dialog; choose Save as PDF there. These controls are design examples and do not generate report data.

## Deliverables

- wireframes/reports.html and wireframes/reports.css — seven responsive, read-only report screens.
- wireframes/reports.js — report and state navigation, static control feedback, and browser print actions.
- wireframes/audit-viewer.html and wireframes/audit-viewer.css — separate Superadmin-only audit viewer prototype.
- wireframes/audit-viewer.js — access-state navigation only.
- annotations/ — report-specific field, filter, permission, state, and unresolved notes.
- handoff/S4-UIX-03-Developer-Handoff.md — field/source mapping, report behavior, calculations, access, output, responsive rules, and audit status.
- handoff/report-permissions.md — per-report access rules and Job History salary gate.
- handoff/audit-field-specification.md — internal candidate audit references, filters, and safe-display status; not approved UI columns.
- handoff/unresolved-report-and-audit-requirements.md — open report and audit questions.
- screenshots/ — captures of the actual rendered HTML at desktop, tablet, and mobile sizes.
- [exports/S4-UIX-03-Wireframes.pdf](exports/S4-UIX-03-Wireframes.pdf) — image-based compilation of desktop captures. The HTML remains the editable source of truth.
- scripts/capture-screenshots.py and scripts/build-pdf.py — repeatable screenshot capture and PDF assembly helpers.

## Screens and state coverage

The seven report pages are Product Master List, Active Employees, All Employees, Employee Job History, Top Customers, Top Products, and Top Sales. Every page has its own canonical report right, filters or filter-gap annotation, read-only result state, no-results state, Print and Save as PDF controls, and access-restricted state.

Employee Job History separately shows: both required rights effective; report right without JOBHISTORY_VIEW; no report right; and no matching history. Salary appears only in the illustrative state with both REPORT_EMPLOYEE_JOB_HISTORY and JOBHISTORY_VIEW. Restricted states contain no salary values.

The Audit Log is a separate screen, not an item in the normal report list. Its navigation entry appears only for the eligible Superadmin state. The eligible Superadmin view shows a generic "Audit record fields" table placeholder awaiting DB Admin confirmation; no candidate database field names are presented as columns. Admin, Regular User, and ineligible Superadmin examples reveal no audit data. Proposed filters remain disabled and marked pending confirmation. No audit records or raw old/new JSON values are displayed.

## Data and requirement notes

- Report examples use records from db/migrations/002_hope_sample_data.sql. The fictional demo seeds are not needed for the displayed examples.
- Top report sample values are illustrative calculations from the checked-in fixture and open S4-DEV-05 / S4-DBA task criteria. They are not live query results, defaults, or stored transaction totals.
- Top Customers is defined in open tasks as total sales value; Top Products as quantity sold; Top Sales as transaction total. Date ranges are inclusive and positive Top N is specified. Top N maximum/default, exact tie-break fields, and some validation details remain unresolved.
- Migration 026’s price-as-of helper filters PRODUCT.status = Active. Open task #140 says current Product status must not prevent historical sale-price resolution. Reconcile this before implementation.
- No Hope ERP Student Guide was found in the repository or the reviewed Sprint 4 output directory. Report fields therefore follow current migrations and the open developer task requirements; gaps remain annotated.
- Report rights exist in db/seeds/030_rights_catalogue.sql, but S1-TST-04 says report screens and APIs were not runtime-tested in its scope.
- No DB Admin-approved audit viewer schema was found. The Task 7 approval package confirms only audit identity generation, not the viewer payload or filters. The CI audit schema is a fixture; HopeDB_audit.sql.txt is legacy SQL; base migration 001 excludes audit objects. Open task #143 requires confirmation and remains open. The audit viewer is provisional, not an approved schema contract, and its table must keep using the generic placeholder until confirmed fields are available.

## Responsive captures

Desktop captures include each report's results and no-results state, Employee Job History restricted states, and all four audit access states. Tablet and mobile folders include each report screen and the eligible Superadmin audit layout. Mobile tables become labeled data cards; filters stack; navigation scrolls horizontally; long names and IDs wrap.

See [screenshots/README.md](screenshots/README.md) for the capture inventory and viewport sizes. Screenshots are generated from the rendered prototypes in Firefox Headless 161.0; they are not fabricated or adapted from unrelated references.

## References reviewed

### Repository and design references

- db/migrations/001_hope_base_structure.sql, 002_hope_sample_data.sql, 003_user_management.sql, 026_product_price_as_of.sql, 035_employee_current_job_as_of.sql, and 038_jobhistory_active_effective_date.sql.
- db/seeds/030_rights_catalogue.sql and docs/testing/S1/S1-TST-04-Permission-Matrix.md.
- db/verification/ci_professor_schema.sql, hope_verification.sql, and hope_source_differences.md.
- HopeDB_audit.sql.txt.
- docs/design/specifications/User-Management-Design.md.
- docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/, docs/design/wireframes/customer-wireframes/Wireframe_CustomerScreen/, docs/design/wireframes/customer-wireframes/Wireframe_Built-Screen/, docs/design/wireframes/customer-wireframes/Wireframe_Job-Timeline_Component-Design/, and docs/design/wireframes/customer-wireframes/Wireframe_HiFi-Mockup(sprint3)/.
- docs/design/system/.
- Sprint 4 local sibling deliverables S4-UIX-01 and S4-UIX-02.

### Sprint 4 issue references

- #170 — S4-UIX-03 Report Screens and Audit Viewer.
- #157 — S4-DEV-04 employee/product reports and two-right Job History access.
- #158 — S4-DEV-05 Top report metrics, date range, Top N, and read-only output.
- #142 — S4-DBA-03 report query criteria and ranking.
- #140 — S4-DBA-01 sale-date price and transaction-total calculation.
- #143 — S4-DBA-04 audit query and DB Admin confirmation requirements.

These issues are currently open. Their text is recorded as task criteria, not as evidence of completed implementation or testing.

## Output directory

The committed deliverables are in `docs/design/wireframes/customer-wireframes/Report-Screens/`.

The wireframes do not change production application behavior, database objects, permissions, or GitHub issue content.
