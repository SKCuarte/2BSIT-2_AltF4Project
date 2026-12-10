# S2-UIX-05 — Usability Review Artifacts

**Issue:** [#114](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/114)
**Repository location:** `docs/design/wireframes/customer-wireframes/Wireframe_Built-Screen/`
**Related documents:** `docs/design/reviews/usability-review-v2.md` and `docs/testing/Polish-Fix-List-v2.md`

## Scope and implementation snapshot

This PR contains review artifacts, not Next.js implementation code. The source snapshot audited is [`main@1b561e0`](https://github.com/SKCuarte/2BSIT-2_AltF4Project/tree/1b561e06287209b039cb62d4489c8a6d605e4669). That snapshot contains authentication, dashboard, and User Management, but no Customer, Product, or Price History page/component/API. S2 developer Issues #90–#97 are open and assigned to `shandeleon09-dot`; no matching S2 implementation PR or branch was found.

Accordingly, this package is a **static source-snapshot implementation-gap audit**, not a runtime visual audit of implemented S2 screens. The app was not started; viewport, interaction, and focus checks are marked **not verified**. The requested visual audit must be rerun after implementation exists.

The reference mockups/state deck are in PRs [#125](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/125) and [#126](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/126), not in the audited `main` snapshot. PR #125 is marked for design review; this package has no evidence that the references are formally approved.

## Start here

1. Read [`REVIEWER-GUIDE.md`](REVIEWER-GUIDE.md) for a concise review route through the evidence.
2. Read [`../../../reviews/usability-review-v2.md`](../../../reviews/usability-review-v2.md) for scope, method, screen status, findings, and open decisions.
3. Read [`../../../../testing/Polish-Fix-List-v2.md`](../../../../testing/Polish-Fix-List-v2.md) for per-screen finding → expected behavior → suggested fix mappings.
4. Open `screenshots/00-contact-sheet.png` or `screenshots/00-index.png`, then review the module PDFs or individual screenshots.

## Evidence package

| Path | Contents |
| --- | --- |
| `screenshots/` | Cover/index/contact sheet, Customer/Product/Price History screens, and standardized state boards |
| `pdf/` | Combined and module/state PDF decks |
| `src/` | Static HTML/CSS design-render sources; not Next.js application code |
| `REVIEWER-GUIDE.md` | Short review plan and report/fix-list map |

## Source and decision status

The report distinguishes **Built**, **Partial** (S1 static prototype only), **Missing**, and **Not verified**. It records no runtime pass for absent S2 pages. Customer field choices, `payTerms`, restore permissions, price-delete semantics, zero prices, duplicate dates, and server-side authorization remain **open/proposed**; no decision date or approval is recorded. Proposed follow-up owners are listed in the report, not represented as having signed off.

This PR contains no Next.js feature code, API implementation, or database/schema change. The `DB ADMIN` PR label was removed because it did not match the contents of this artifact-only diff.

## Sprint 3 Employee wireframes — S3-UIX-02

The separate Employee management/profile wireframe package is in [`employee/README.md`](employee/README.md). It includes the [20-page deck](pdf/S3-UIX-02-Employee-Wireframes.pdf), grouped PDFs, individual screen exports in `screenshots/employee/`, and static HTML sources under `src/mockups/`.

The Employee package records unresolved Employee View and Restore policies and reserves the Job History area for S3-UIX-03. Its native Figma file is currently a blank, unshared draft because the connected Starter plan rejected design authoring at its tool-call limit; the repository package is the reviewable artifact and the Figma deliverable remains incomplete.
