# S2-UIX-02 — Product & Price History Wireframes

Static wireframe package for [Issue #111](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/111). This package is included in the repository under `docs/design/wireframes/customer-wireframes/Wireframe_Product-Price/`.

## Open

Open `product-price-wireframes.html` directly in a modern browser. It is self-contained, uses inline CSS, and does not require a live server or external assets.

## Contents

| File | Purpose |
|---|---|
| `product-price-wireframes.html` | Product list, search/unit filters, create/edit forms, current-price indicator, Price History table/modal, add/edit/delete dialogs, permission matrix, and phone layout. |
| `screen-spec.md` | Screen, field, state, permission, validation, responsive, and traceability specification. |
| `deliverables.md` | Deliverable register, acceptance mapping, source traceability, and open questions. |
| `issue-111.json` | Snapshot of the GitHub issue metadata and description. |

## Acceptance coverage

- Product list and search/unit filtering
- Create/edit product form with the database `unit` values
- Current-price indicator based on the latest effective date
- Price History management table/modal with add/edit/delete controls
- Visible permission markers for View, Add, Edit, Delete/Restore, and Price History

## Rendering verification

The HTML was parsed for balanced structure and missing in-page anchors, then opened in headless Firefox at desktop size. The rendered wireframes were checked for the list, forms, current-price indicator, Price History dialog/table, delete/restore dialogs, permission matrix, and responsive phone layout. The source is intentionally compact; line count does not reflect its full 39 KB of HTML and inline CSS.

## Related Customer wireframes

The companion S2-UIX-01 Customer package is at `docs/design/wireframes/customer-wireframes/Wireframe_CustomerScreen/` and is in scope for the combined PR description.
