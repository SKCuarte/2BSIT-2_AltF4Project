# Hope, Inc. ERP — S2-UIX-03 Mockups and Developer Handoff

**Issue:** [#112](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/112) — `[S2-UIX-03] Hi-fi mockups and handoff notes`
**Scope:** Customer, Product, and Price History screens
**Status:** For design review and developer estimation

This package contains 25 high-fidelity screens (27 PDF pages including cover and index), per-screen PNG assets, static HTML/CSS source, and developer handoff notes for each screen group.

## Quick navigation

- [`High-Fidelity-Mockups.pdf`](High-Fidelity-Mockups.pdf) — complete deck
- [`Customer-Mockups.pdf`](Customer-Mockups.pdf) — Customer screens C01–C12
- [`Product-Mockups.pdf`](Product-Mockups.pdf) — Product screens P01–P07
- [`Price-History-Mockups.pdf`](Price-History-Mockups.pdf) — Price History screens PH01–PH06
- [`assets/00-legend.png`](assets/00-legend.png) — screen index and permission key
- [`assets/00-contact-sheet.png`](assets/00-contact-sheet.png) — visual overview
- [`handoff/README.md`](handoff/README.md) — cross-screen rules, tokens, and permission matrix
- [`handoff/ambiguities.md`](handoff/ambiguities.md) — consolidated open decisions

## Screens

| Group | Screens | Viewports |
| --- | --- | --- |
| Customer | C01–C11 desktop; C12 phone | 1440×900; phone 390×844 |
| Product | P01–P06 desktop; P07 phone | 1440×900; phone 390×844 |
| Price History | PH01–PH05 desktop; PH06 phone | 1440×900; phone 390×844 |

Each screen has a matching HTML source in `mockups/`, PNG in `assets/`, and per-group handoff notes in `handoff/customer/`, `handoff/product/`, or `handoff/price-history/`.

## Design foundation and handoff

The mockups use the Hope, Inc. design-system palette, typography, spacing, control dimensions, radii, and sidebar sizing. Permission markers follow the canonical Customer, Product, and Price action rights. The notes document field/database mapping, validation, responsive behavior, and role-based visibility.

Unresolved requirements are proposals, not approved decisions. See [`handoff/ambiguities.md`](handoff/ambiguities.md) for the 42-item register and the “Needs design-owner decision” status for each item.

## Reproduce the mockups

From a repository checkout, run:

```bash
cd docs/design/wireframes/customer-wireframes/Wireframe_Mockup-and-Handoff/mockups
node generate.mjs
./render.sh
./build-pdf.sh
```

Requirements: Node.js, Python 3 (for a portable `file://` URL), headless Firefox, ImageMagick (`magick`), and the shell utilities used by the scripts. The scripts resolve the package location relative to their own files; they do not depend on a personal `/home/...` directory or an external image service. Generation/rendering overwrites the corresponding package HTML, PNG, and PDF artifacts, so review the resulting diff before committing regenerated files.

## Package contents

```text
Wireframe_Mockup-and-Handoff/
├── High-Fidelity-Mockups.pdf
├── Customer-Mockups.pdf
├── Product-Mockups.pdf
├── Price-History-Mockups.pdf
├── assets/
│   ├── 00-cover.png
│   ├── 00-legend.png
│   ├── 00-contact-sheet.png
│   ├── customer/        # C01–C12
│   ├── product/         # P01–P07
│   └── price-history/   # PH01–PH06
├── handoff/
│   ├── README.md
│   ├── ambiguities.md
│   ├── customer/
│   ├── product/
│   └── price-history/
└── mockups/
    ├── generate.mjs
    ├── render.sh
    ├── build-pdf.sh
    ├── mockup.css
    └── *.html
```
