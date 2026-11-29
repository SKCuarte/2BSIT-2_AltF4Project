# S2-UIX-01 — Customer wireframes (Issue #110)

Low/mid-fidelity wireframe package for the Customer module. The package is included in this repository at `Customer_Wireframes/Wireframe_CustomerScreen/` and is in scope alongside the Product/Price History package in the combined PR description.

## Open

Open `customer-wireframes.html` directly in a modern browser. It is a static page with local CSS and no build step, live server, or external assets.

## Contents

| File | What it is |
| --- | --- |
| `customer-wireframes.html` | Customer list, search/filter states, create/edit forms with payment terms, detail view, deactivate/restore dialogs, blocked-deactivation state, responsive variants, and state/permission notes. |
| `customer-wireframes.css` | Hope, Inc.-aligned styling and responsive layouts. |
| `S2-UIX-01-screen-spec.md` | Screen inventory, field mapping, validation, permissions, states, responsive and accessibility notes. |
| `S2-UIX-01-deliverables.md` | Acceptance traceability, sources, inconsistencies, and open questions. |
| `issue-110.json` | Snapshot of Issue #110 metadata and description. |

## Acceptance coverage

- Customer list with search and status/payment-term filters
- Create and edit forms including the `payTerms` (payment terms) field
- Customer detail view
- Soft delete/deactivate with blocked-by-related-records state
- Restore from the Inactive filter
- Layout aligned with the Hope, Inc. sidebar and design system

## Open questions

The wireframes flag decisions still needing design-owner acknowledgement, including the View/Restore permission mapping, `payTerms` versus database `terms`, and the approved field/column set. See `S2-UIX-01-deliverables.md` §5.
