# S4-UIX-02 — Payment Entry and Customer Balance Wireframes

Static, editable HTML and CSS references for recording payments against sales, viewing payment history, and tracing outstanding balances from customers to transactions.

## Preview

Open [wireframes/payment-balance.html](wireframes/payment-balance.html) in a modern browser. No server, build step, external asset, or JavaScript is required. Use the screen index or left navigation to jump between the 11 screen states. Inputs and buttons are examples; they do not save or calculate live data.

## Deliverables

- [wireframes/payment-balance.html](wireframes/payment-balance.html) — 11 screens and states in one responsive prototype.
- [wireframes/payment-balance.css](wireframes/payment-balance.css) — Hope, Inc. token-based visual styles and responsive layouts.
- [wireframes/assets/capture-pages/](wireframes/assets/capture-pages/) — single-screen capture pages derived from the primary HTML and shared CSS for rendering the PNG set.
- [annotations/payment-entry.md](annotations/payment-entry.md) — field relationships, sequence, and validation.
- [annotations/payment-history.md](annotations/payment-history.md) — history fields, totals, filters, and access notes.
- [annotations/customer-balances.md](annotations/customer-balances.md) — field map, calculations, state labels, and sample data.
- [annotations/permissions.md](annotations/permissions.md) — payment and balance access gaps, action by action.
- [handoff/S4-UIX-02-Developer-Handoff.md](handoff/S4-UIX-02-Developer-Handoff.md) — screen and field specifications, calculations, interactions, responsive guidance, and source notes.
- [handoff/unresolved-payment-requirements.md](handoff/unresolved-payment-requirements.md) — project decisions requiring confirmation.
- [screenshots/](screenshots/) — PNG captures rendered from this HTML at desktop, tablet, and mobile widths.
- [exports/S4-UIX-02-Wireframes.pdf](exports/S4-UIX-02-Wireframes.pdf) — consolidated PDF made from the rendered wireframe captures.

## Screen index

1. Payment Overview
2. Customer Balance List
3. Customer Balance Detail
4. Payment Entry — Initial State
5. Payment Entry — Transaction Selected
6. Payment Entry — Validation States
7. Payment History
8. Transaction Payment Breakdown
9. Customer Balance Summary
10. Unpaid, Partially Paid, and Paid States
11. Unresolved Payment Scenarios

## Source findings and limitations

- The Student Guide file was not found in the repository or searched Hope document folders. The checked-in sample-data migration says its records were transcribed from the October 2026 guide.
- S4-UIX-01 Sales Entry HTML/CSS and screenshots were found under /home/blck/Documents/Hope, Inc/Sprint_4/S4-UIX-01/. Its README references handoff documents that were absent from the directory inventory. Available wireframes and annotations were reviewed.
- Migration 001 links PAYMENT to SALES through sale_id, but leaves sale_id nullable. Open developer task #156 proposes a sale-first form. This mismatch is called out in the prototype and unresolved-requirements document.
- hope_verification.sql filters price history to Active rows. Migration 026 and open task #140 say inactive history remains eligible for historical as-of pricing. Sale amounts in the prototype are illustrative and the pricing decision is unresolved.
- The reviewed PAYMENT table contains no payment method. No payment method, receipt attachment, or unapproved payment permission was added.
- GitHub developer/database tasks remain open. Proposed behavior is labeled in the UI and documentation; it is not presented as approved behavior.
- The wireframes do not change production frontend or backend behavior, database migrations or seeds, permissions, or GitHub issue content.

## Screenshot sizes

- Desktop: 1600 × 1200 pixels for the 11 screen states.
- Tablet: 860 × 1400 pixels for Payment Overview, Customer Balance List, Payment Entry with a selected sale, and Payment History.
- Mobile: 390 × 2200 pixels for the same four views.

The screenshots capture the actual HTML/CSS prototype. Mobile tables switch to labeled cards; forms and summary cards stack; desktop navigation collapses to a horizontal screen list.

## Preview and export notes

The HTML is the primary editable artifact. The PDF is an image-based compilation of screenshots rendered from the prototype; it is not a separate source of interaction behavior. See screenshots/README.md for the capture set and sizes.
