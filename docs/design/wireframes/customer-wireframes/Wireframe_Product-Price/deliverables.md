# S2-UIX-02 — Deliverable Register

**Issue:** [#111](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/111), `[S2-UIX-02] Wireframes: product and price history screens`
**Prepared:** 2026-11-29
**Repository location:** `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/`

The repository reference folders were reviewed read-only. The deliverables are stored in the repository under the paths below.

## Issue summary

Issue #111 asks for low/mid-fidelity Product and Price History wireframes covering:

- Product list with search and filtering
- Product create/edit forms with `unit`
- Current-price indicator
- Price History management with add/edit/delete controls
- Permission-gated View, Add, Edit, Delete/Restore, and Price History actions

The issue is open, labelled `UI/UX DESIGNER` and `Sprint 2`, assigned to `marlgembarozo`, with a Sprint 2 milestone due 2026-11-24. One issue comment from the assignee points reviewers to the repository artifact. The issue's permission and field decisions below still need explicit design-owner acknowledgement.

## Deliverables

### D1 — Product & Price wireframe set

- **Name:** `product-price-wireframes.html`
- **Purpose:** Visual review of Product list/search, create/edit, current-price display, Price History table/modal and CRUD dialogs, permission markers, and phone layout.
- **Acceptance criteria:** Both Issue #111 acceptance criteria.
- **Format/location:** Static HTML at `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/product-price-wireframes.html`.
- **Sources:** Issue #111 and related Issues #93–#97/#104; migrations 001/002/003; current-price verification SQL; Hi-Fi handoff; design-system files; built UI and usability fix list.
- **Render check:** The 39 KB file is compactly formatted, not content-limited to its 61 physical lines. HTML structure and in-page anchors were validated; the page was rendered in headless Firefox and checked for the list, forms, current-price state, Price History modal/table, dialogs, permission matrix, and phone view.
- **Open decisions:** View and Restore rights; Price History view access; price-row deletion semantics; effective-date editing; current date vs selected date; category/filter naming.

### D2 — Screen specification

- **Name:** `screen-spec.md`
- **Purpose:** Screen inventory, Product and Price History field mapping, states, validation, permissions, responsive behavior, and traceability.
- **Acceptance criteria:** Supports both acceptance criteria.
- **Format/location:** Markdown at `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/screen-spec.md`.
- **Sources:** Same sources as D1, plus the canonical rights catalogue in migration 003.
- **Open decisions:** Explicitly marked in the specification; no unresolved rule is presented as approved.

### D3 — Issue snapshot

- **Name:** `issue-111.json`
- **Purpose:** Snapshot of Issue #111 title, body, labels, assignee, milestone, comments, and URL.
- **Acceptance criteria:** Traceability support.
- **Format/location:** JSON at `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/issue-111.json`.
- **Source:** GitHub Issue #111.

### D4 — Package README

- **Name:** `README.md`
- **Purpose:** Opening instructions, contents, acceptance coverage, and rendering verification.
- **Format/location:** Markdown at `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/README.md`.

## Acceptance-criteria traceability

| Requirement | Evidence in `product-price-wireframes.html` |
|---|---|
| Product list and search | Section 01, including list and no-results state |
| Create/edit forms with `unit` | Section 02, including validation state |
| Current-price indicator | Section 03, current/future/missing-price states |
| Price History table/modal | Section 04 |
| Add/edit/delete price controls | Sections 04–06 |
| View/Add/Edit/Delete/Restore/Price History permission-gated actions | Sections 01, 03–08 and permission matrix |
| Phone layout | Section 08 |

## Source traceability

| Need | Source |
|---|---|
| Product fields and unit CHECK values | `db/migrations/001_hope_base_structure.sql` |
| Sample Product and Price History values | `db/migrations/002_hope_sample_data.sql` |
| Product and Price rights names | `db/migrations/003_user_management.sql`, `db/seeds/030_rights_catalogue.sql` |
| Current-price effective-date resolution | `db/verification/hope_verification.sql` and related verification SQL |
| Product list columns and action/price controls | `docs/design/mockups/s1-uix-04/Hi-Fi_mockup.md`; `docs/design/prototypes/s1-uix-03/script.js` |
| Sidebar, typography, controls, cards, dialogs | Design-system and Hi-Fi files |
| Responsive and footer cautions | `docs/design/reviews/s1-uix-05-built-screens/S1-UIX-05-Fix-List.md` |
| Filter/search behavior | Issue #93 |
| Unit validation and create/edit feedback | Issue #94 |
| Soft delete/restore | Issue #95 |
| Price CRUD/effective date/duplicate validation | Issue #96 |
| Current-price and per-action rights | Issue #97 |
| Test coverage | Issue #104 |

## Inconsistencies and open questions

1. The Hi-Fi handoff/prototype uses a generic `Price` column; the database stores effective-dated `unit_price` rows in `PRICEHIST`.
2. The rights catalogue has Add/Edit/Delete Product and Add/Edit/Delete Price, but no separate View Product or View Price right.
3. Issue #95 requires Product restore, but no separate Restore right is catalogued.
4. Issue #93 mentions category/unit filtering, but migration 001 has `unit` and no category column.
5. `product_name` is shown as required in the form concept, but migration 001 does not declare it `NOT NULL`.
6. The database allows `unit_price >= 0`; Issue #96 does not decide whether zero is valid.
7. `effective_date` is part of the `PRICEHIST` composite primary key. It is unclear whether Edit may change it or should create a new row.
8. “Delete price” is not resolved as physical deletion or status-to-Inactive.
9. Issue #97 allows current/selected-date display, but does not require a selected-date control.
10. P-004 has no active price in the sample data; the wireframe includes this missing-price state.

**Design-owner acknowledgement:** The questions above are documented, but the GitHub record currently contains no explicit acknowledgement or resolution from the design owner. This review requirement is **not yet met**. Please obtain and record a design-side response before requesting re-review.

## Definition of Done

Issue #111 requires a single-responsibility PR linked with `Closes #111`, peer review, and merge into `main`. The Customer package for Issue #110 is also included in this combined PR; its location is `docs/design/wireframes/customer-wireframes/Wireframe_CustomerScreen/`.
