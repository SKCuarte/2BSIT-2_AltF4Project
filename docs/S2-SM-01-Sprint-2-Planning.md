# Sprint 2 Planning Notes: Customer and Product Modules

## Planning record and evidence

The Sprint 2 milestone describes database views, constraints, price-history queries, and Customer/Product UI and API workflows with server-side RBAC enforcement. Issue [#98](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/98) was created on November 19, 2026, and the Sprint 2 milestone due date was November 24, 2026. The repository records no explicit sprint start date or task-level deadlines, so November 19-24 is treated here as the available six-calendar-day planning window, not as a verified meeting decision.

## Deliverables and ownership

| Workstream | Scope | Owner / tracked work |
| --- | --- | --- |
| Database | Active Customer/Product views and indexes; current-price-as-of-date query; validation constraints; child-record delete checks; demo data and search performance. | DB Admin: [#84-#89](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/84) |
| Customer and Product application | Customer/Product list and search; create/edit; soft delete/restore; price-history add/edit/delete; current-price display and per-action rights checks. | Developer: [#90-#97](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/90) |
| Verification | Customer/Product test cases, price-history coverage, permission checks, soft-delete/restore and child-delete behavior, regression, and bug triage. | Tester: [#103-#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/103) |
| Design | Customer and Product/price-history wireframes, mockups and handoff notes, empty/error/confirmation states, and usability review. | UI/UX Designer: [#110-#114](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/110) |
| Sprint coordination | Planning and board setup, Sprint 1 follow-up, impediment tracking, burndown, and review/retrospective. | Scrum Master: [#98-#102](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/98) |

These workstreams describe the issue ownership and scope; they do not imply unrecorded meeting decisions or task-level commitments.

## Compressed timeline proposal

The following is a dependency-based sequence that could fit the recorded November 19-24 window. It is a planning proposal, not evidence that the team adopted these day-by-day assignments:

1. **Day 1 - Align and unblock:** confirm scope, owners, acceptance criteria, and database-to-application handoffs; identify schema and access-policy risks.
2. **Days 1-2 - Database and design foundation:** validate Customer/Product views, constraints, price-history query requirements, and child-delete rules while design finalizes the Customer and Product flows.
3. **Days 2-4 - Build:** implement the Customer/Product list and CRUD flows, soft delete/restore, price-history operations, current-price display, and server-side per-action authorization against the agreed schema.
4. **Days 4-5 - Verify and integrate:** execute role/permission, validation, price-history, delete/restore, and regression checks; log and triage defects, then retest fixes.
5. **Day 6 - Review and closeout:** demonstrate completed acceptance criteria, record known carryover and blockers, update issue/board status, and capture retrospective actions.

Because the schedule is compressed, the database contract and permission expectations need confirmation before dependent application work; testing should begin as soon as each workflow is available rather than waiting for the whole module.

## Status and blocker snapshot

As of December 9, 2026, the November 24 milestone date has passed. The repository's Sprint 2-labeled issue list contains 31 issues: 23 closed and 8 open. The open items are [#98-#102](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/98), [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105), [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109), and [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200). Issue assignees alone did not establish a priority order; a provisional board ordering is now recorded below.

Issue #200 was opened on December 5, after the original milestone due date. It identifies a Main Supabase schema reconciliation as a blocker and says dependent Sprint 2 implementation should wait for the team's decision and successful Dev validation. Record this as a current carryover/blocker; do not imply it was raised before the original Sprint 2 deadline.

## Project Board follow-up

The owner-level **Hope ERP - Sprint Board** contains a **Sprint 2** view filtered to the Sprint 2 milestone. It shows all 31 matching issues, and each issue is assigned. A single-select **Priority** field is visible on the view, with these values:

| Priority | Sprint 2 issues |
| --- | --- |
| P0 - Blocker | [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200), the post-deadline schema reconciliation blocker |
| P1 - High | [#98](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/98), [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105), [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) |
| P2 - Medium | [#99-#102](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/99) |
| P3 - Low | The 23 closed Sprint 2 issues: [#84-#97](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/84), [#103-#104](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/103), [#106](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/106), [#108](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/108), and [#110-#114](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/110) |

This is a provisional ordering for board triage, not a change to the original milestone dates or evidence that the team adopted a new sprint schedule. The Project remains private; its visibility and access settings were not changed.
