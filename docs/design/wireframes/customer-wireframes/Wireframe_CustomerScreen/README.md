# S2-UIX-01 — Customer wireframes (Issue #110)

Low/mid-fidelity wireframe package for the Customer module, prepared for
[Issue #110](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/110).

**Open this first:** `customer-wireframes.html` — double-click it, or run
`xdg-open customer-wireframes.html`. It is a single static page with no build step,
no server, and no external assets.

## Contents

| File | What it is |
| --- | --- |
| `customer-wireframes.html` | The wireframe set: overview and flow, list, search/filter states, create form (with payment terms), edit form, detail view, deactivate confirmation, blocked deactivation, restore confirmation, responsive variants, and state/permission/token notes. |
| `customer-wireframes.css` | Wireframe styling built from the Hope, Inc. design-system tokens and the approved 240 px sidebar shell. |
| `S2-UIX-01-screen-spec.md` | Developer-facing specification: screen inventory, toolbar/column/field definitions, validation, state matrix, permission matrix, responsive and accessibility notes, out-of-scope list. |
| `S2-UIX-01-deliverables.md` | Deliverable register: purpose, acceptance-criterion mapping, source files, format/location, gaps, inconsistencies, and open questions. Start here for the audit trail. |
| `issue-110.json` | Exact GitHub issue payload used for this work (title, body, labels, assignee, milestone, comments). |

## Coverage against the issue

- Customer list with search and status/payment-term filters
- Create and edit forms including the `payTerms` (payment terms) field
- Customer detail view
- Soft delete (deactivate) with a blocked-by-related-records state
- Restore from the Inactive filter
- Layout aligned to the approved main-page sidebar and design system

## What this package is not

- It is not production code, an API contract, or a database migration.
- The package is part of this repository under
  `docs/design/wireframes/customer-wireframes/Wireframe_CustomerScreen/`.
- It does not decide the authorization or database naming questions listed below.

## Decisions intentionally deferred

- **View and Restore rights:** No new rights are assumed by these wireframes. The
  View-right question in #90 and Restore-right question in #92 are deferred to
  `@shandeleon09-dot`, the implementation assignee for those tickets. If the
  decision requires catalogue/schema changes, the DB Admins should review it.
- **`payTerms` vs `terms`:** The UI keeps the issue's `payTerms` term and the
  “Payment terms” label; the existing database column is `terms`. The canonical
  API/schema mapping and required values are deferred to the DB Admins assigned
  to #86 (`@elijahpangilinan2005-prog` and `@johnelijah0322-dev`), with the
  Customer form implementation owner for #91 (`@shandeleon09-dot`) confirming
  the API mapping.

These are acknowledged decisions for implementation, not missing Customer
wireframe deliverables. See `S2-UIX-01-deliverables.md` §5.

## Note on the source PDFs

`docs/design/mockups/s1-uix-04/High Fidelty Wireframe.pdf`, the landing-page PDFs, and the login
wireframe PDF are image-heavy design boards. Text extraction was not reliable in this
environment, so the written handoff (`Hi-Fi_mockup.md`) and the built preview were used
for the Customer and shell details. None of those PDFs contains a Customer screen.
