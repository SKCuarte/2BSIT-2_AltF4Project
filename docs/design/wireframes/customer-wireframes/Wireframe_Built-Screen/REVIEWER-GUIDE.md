# S2-UIX-05 Reviewer Guide

This PR is an artifact-based **implementation-gap audit**, not a runtime visual audit. It inspects [`main@1b561e0`](https://github.com/SKCuarte/2BSIT-2_AltF4Project/tree/1b561e06287209b039cb62d4489c8a6d605e4669). The S2 Customer, Product, and Price History Next.js pages are absent from that snapshot, and the app was not run.

## Suggested review path

1. Read [`README.md`](README.md) for the audit scope and runtime limitation.
2. Read [`../../../reviews/usability-review-v2.md`](../../../reviews/usability-review-v2.md) §1–§4 for the conclusion, method, implementation inventory, and 25-screen status table.
3. Review §5 for evidence and findings. The report totals 25 findings: 12 High, 9 Medium, 4 Low.
4. Open [`../../../../testing/Polish-Fix-List-v2.md`](../../../../testing/Polish-Fix-List-v2.md). Each finding row maps an ID and screen to the observed issue, expected behavior, suggested fix, severity, and evidence file/component.
5. Review the report’s open-decision register before treating any proposed copy, permission, field, price, or authorization behavior as approved.
6. Use `screenshots/00-contact-sheet.png` or `screenshots/00-index.png` for navigation, then open a module PDF or individual PNGs.

## What the evidence establishes

- It inventories the app code at `main@1b561e0`; it finds auth, dashboard, and User Management, but no S2 Customer/Product/Price History routes or API surfaces.
- It marks 0 screens Built, 5 Partial in the S1 static prototype only, and 20 Missing.
- It does **not** establish runtime appearance, responsive behavior, focus handling, or interaction for the missing S2 pages. Those are explicitly Not verified.
- The S2-UIX-03 hi-fi handoff and S2-UIX-04 states are in open PRs #125/#126, not in the audited `main` snapshot, and no formal approval record was found in this audit.
- Issues #90–#97 are still open; no S2 implementation PR/branch was found. Therefore, the visual-audit acceptance criterion needs a follow-up audit after the app pages are implemented.

## Review ownership

The open decisions are **not resolved by this UI/UX audit**. The report identifies proposed follow-up owners by role/person and notes that no decision date or approval acknowledgement is recorded.

## Sprint 3 Employee package

For S3-UIX-02, use [`employee/README.md`](employee/README.md) and [`pdf/S3-UIX-02-Employee-Wireframes.pdf`](pdf/S3-UIX-02-Employee-Wireframes.pdf). The package has 18 Employee screens/states plus cover and index, with individual PNGs in `screenshots/employee/`.

The source comparison and unresolved Employee View/Restore policies are documented in the Employee README and E18. The Job History panel is reserved for S3-UIX-03; no detailed timeline component is included. The Figma link points to a blank, unshared draft because the connected Starter plan call limit prevented authoring.
