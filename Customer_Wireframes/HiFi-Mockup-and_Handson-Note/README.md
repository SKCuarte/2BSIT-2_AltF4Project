# S4-UIX-04 — High-Fidelity Mockups and Developer Handoff

This local design package brings the Sprint 4 Sales, Payment and Balance, Reports, and Audit Viewer references together in one reviewable set. It contains editable HTML/CSS prototypes, freshly rendered screenshots, navigation and traceability, module handoff notes, a consolidated ambiguity register, and PDF exports.

The prototypes are static references. They do not query the ERP, persist records, calculate live balances, enforce permissions, or change audit data. Illustrative records and any proposed behavior remain labeled in the source screens.

## Preview

Open [`index.html`](index.html) in a browser for the package screen index and links to each prototype. Each prototype is independently editable:

- [Sales Entry and Line Items](mockups/sales/sales-entry.html)
- [Payment Entry and Customer Balance](mockups/payment-balance/payment-balance.html)
- [Seven Reports](mockups/reports/reports.html)
- [Audit Viewer](mockups/audit-viewer/audit-viewer.html)

The Reports and Audit prototypes use small local scripts to switch illustrative review states. They do not submit data or contact a service.

## Source status and limits

The three requested S4-UIX packages were opened and reviewed before producing this package. Their HTML/CSS, annotations, and developer handoffs are preserved in this output. The UIX-04 work packages and renders those sources; it does not silently promote their proposals to approved production rules. Existing `UNRESOLVED`, `REQUIRES CONFIRMATION`, `REQUIRES DB ADMIN CONFIRMATION`, and `PROPOSED — NOT APPROVED` labels remain visible in the screens and notes.

The Student Guide was not found in the repository or the sibling UIX output folders. The Sprint 4 issue texts reviewed by the source UIX packages are open task references, not evidence of implementation or approval. No DB Admin-approved audit schema or safe field allowlist was found. The bundled Audit Viewer matches the merged S4-UIX-03 source: its table uses a generic "Audit record fields" placeholder pending DB Admin confirmation and presents no candidate database headings. See the source handoffs and [ambiguity register](handoff/ambiguity-register.md).

The current Hope design-system stylesheet was verified at `Design System and visual foundation for the Hope, Inc/style.css`. The source prototypes use its approved light-theme tokens and responsive conventions. Report permissions are defined in `db/seeds/030_rights_catalogue.sql`, but the source handoff notes that report surfaces were not runtime-tested in the cited test scope.

## Screenshots and PDFs

Ninety fresh screenshots are rendered from the copied HTML sources by Firefox at the reference sizes: 48 desktop captures at 1440 × 900, 21 tablet captures at 768 × 1024, and 21 mobile captures at 390 × 844. Desktop covers all source states; tablet and mobile captures show representative responsive states from each module. See [screen-index.csv](handoff/screen-index.csv) for screen ID, source UIX, state, viewport, asset path, and source HTML.

Rendered assets are in `assets/desktop/`, `assets/tablet/`, and `assets/mobile/`. The package also includes a cover, screen index image, and contact sheet in `assets/`. PDF files are in `exports/`.

Re-render screenshots (Firefox required):

```sh
./scripts/render.sh
```

Render one viewport only:

```sh
./scripts/render.sh --viewport mobile
```

Rebuild the cover, screen index image, and contact sheet after captures (ImageMagick required):

```sh
python3 scripts/build_assets.py
```

Build module PDFs and the consolidated PDF (ImageMagick required):

```sh
./scripts/build-pdf.sh
```

The PDFs are image-based exports of rendered desktop states. The HTML/CSS files remain the editable source. Report Print and Save as PDF controls are part of the report prototype and invoke the browser print dialog; they do not run report queries. No print or export controls are added to Sales, Payments, or Audit Viewer.

## Handoff

- [Sales module handoff](handoff/sales/S4-UIX-01-Developer-Handoff.md)
- [Payment and balance handoff](handoff/payment-balance/S4-UIX-02-Developer-Handoff.md)
- [Reports handoff](handoff/reports/S4-UIX-03-Developer-Handoff.md)
- [Audit field specification](handoff/audit-viewer/audit-field-specification.md)
- [Consolidated permission matrix](handoff/permission-matrix.md)
- [Field and validation specifications](handoff/field-and-validation-specifications.md)
- [Responsive behavior](handoff/responsive-behavior.md)
- [Print and PDF behavior](handoff/print-and-pdf-behavior.md)
- [Interaction notes](handoff/interaction-notes.md)
- [Consolidated ambiguity register](handoff/ambiguity-register.md)

## Output location

`/home/blck/Documents/Hope, Inc/Sprint_4/S4-UIX-04/`

This local design package does not modify production behavior or publish repository changes. No commit, push, pull request, merge, or issue edit is included.
