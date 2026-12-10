# Hope, Inc. ERP — S2-UIX-04 standardized UI states

**Issue:** [#113](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/113) — `[S2-UIX-04] Empty, error and confirm-delete states`
**Scope:** Empty states, validation/API errors, Customer/Product deactivation confirmation, neutral price-delete confirmation, and child-record delete blocking
**Modules:** Customer, Product, Price History
**Status:** For design review

This package provides reusable state mockups and a screen-by-screen specification grounded in Issue #113, the Hope, Inc. design system, the current schema, and the linked UI tickets.

## Branch scope

PR #124 (S2-UIX-02) and PR #125 (S2-UIX-03) have merged into `main`. PR #126 is updated with a merge from the current `origin/main`; its diff contains only `docs/design/wireframes/customer-wireframes/Wireframe_Empty-Error-Confirm/`. The earlier shared-commit observation described branch ancestry, not whether the PRs had merged.

## Package contents

- `Empty-Error-Confirm-States.pdf` — 21 pages: cover, state index, 15 desktop state examples, and 4 phone examples.
- `STATE-SPEC.md` — triggers, messages, actions, grounded/proposed copy register M1–M14, pattern reuse matrix, responsive and accessibility rules, open items, and asset map.
- `assets/00-contact-sheet.png` — visual overview of the deck.
- `assets/` — cover, index, and state-specific PNGs.
- `mockups/` — 21 static HTML boards, shared CSS, generator, renderer, and PDF/contact-sheet builder.

The 19 state boards distinguish empty data from no search results, cover field/API errors, Customer/Product deactivation, neutral Price History deletion confirmation, child-record blocking, and phone variants.

## Verification

- `STATE-SPEC.md` includes the M1–M14 message register and Customer/Product/Price History reuse matrix.
- The PDF was inspected and contains 21 pages.
- The contact sheet was visually inspected against the individual state assets; it shows the cover/index, desktop states, and phone states.
- The branch diff was checked to contain no S2-UIX-01, S2-UIX-02, or S2-UIX-03 package paths.

## Build and preview

### Dependencies

- Node.js (the generator uses Node built-in modules; no npm package install is required)
- Bash and standard shell utilities, including `timeout`
- Python 3 (creates a portable `file://` URL for Firefox)
- Firefox with headless support
- ImageMagick 7 (`magick`)

### From a repository checkout

```bash
cd docs/design/wireframes/customer-wireframes/Wireframe_Empty-Error-Confirm/mockups
node generate.mjs
./render.sh --force
./build-pdf.sh
```

The scripts resolve the package root from their own locations; they do not depend on a personal `/home/...` directory. `render.sh` skips PNGs that already exist by default; use `./render.sh --force` to regenerate all boards. The PDF builder uses a unique temporary directory and removes only that directory when it exits. Generation/rendering updates package outputs, so review the diff before committing regenerated files.

Rendered viewports are 1440 × 900 (desktop) and 390 × 844 (phone). Avenir Next and Segoe UI may fall back to the next font in the approved CSS stack if not installed.

## Design decisions awaiting sign-off

- **UI/UX sign-off owner:** Marl Gem Barozo (`marlgembarozo`), the UI/UX Designer assigned to Issue #113. Requested decisions: soft-vs-hard delete presentation/copy and whether Price History should show no blocked-delete state.
- **Schema confirmation owner:** John Elijah Pangilinan (DB Admin, per the repository team roles). Confirm the applicable delete semantics and that `PRICEHIST` has no child records under the current schema.

These are owner assignments for follow-up, not recorded approvals. The current issue/PR comments contain no explicit acknowledgement of these decisions. `STATE-SPEC.md` §8 lists the open questions; it notes that Price History blocked-delete is currently **not applicable** because the schema has no child tables.
