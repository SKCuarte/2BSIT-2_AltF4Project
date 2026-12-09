# Sprint 4 Planning Notes and Board

- **Planning snapshot:** December 9, 2026
- **Approved planning source:** `Hope Sprint Task(1).xlsx`, Task Plan sheet
- **Workbook window:** Weeks 7–8, Sprint Days 1–10
- **Calendar dates / milestone due date:** Not specified in the workbook or Sprint 4 milestone; none are inferred here.
- **Board:** [Hope ERP - Sprint Board, Sprint 4 view](https://github.com/users/SKCuarte/2BSIT-2_AltF4Project/projects/1/views/9)
- **Milestone:** [Sprint 4](https://github.com/SKCuarte/2BSIT-2_AltF4Project/milestone/4)

## Sprint goal

Deliver and verify the workbook’s Sales, Payments, and Reports work: date-effective sales line amounts and totals; sale entry and detail editing; payment recording and calculated balances; seven read-only reports; and a Superadmin-only audit viewer. Coordinate DBA, Developer, UI/UX, and Tester handoffs while retaining approved access controls and leaving unresolved business rules explicit.

This goal summarizes the approved task workbook; it does not add schema, payment, or permission policy.

## Scope and current status

The Sprint 4 milestone contains 30 planned task issues. All 30 issues have an Acceptance Criteria section. In the current workflow snapshot, seven are Done, #172 is In Progress, #190 is In Review, and 21 remain Todo. The existing Project Board has one additional linked PR card for #241.

| Workstream | Issues and planned deliverables | Snapshot |
| --- | --- | --- |
| DB Admin | [#140–#145](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/140): sales line amounts/totals; payment balance view; seven-report data queries; audit query; sales child-delete verification; final DB rebuild/backup review. | #140–#142 are Done with merged PRs #225, #226, and #228; their recorded `HOPE migrations / verify` checks passed. #143–#145 are Todo. |
| Developer | [#154–#161](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154): Sales list/header, sale detail CRUD with price as of sale date, payments, seven reports, balances, Sales soft-delete/restore, and audit viewer. | All eight are Todo. |
| UI/UX Designer | [#168–#172](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/168): Sales entry, payment/balance, Reports/audit viewer wireframes, handoff mockups, and final UI review. | #168–#171 are Done. #172 is In Progress; linked PR #241 has changes requested. Its separate board card was moved from Todo to In Progress during this planning-board review. |
| Tester | [#179–#184](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/179): sale price-as-of-date, payments/balances, all seven reports, end-to-end sales, regression, and final sign-off. | All six are Todo. Do not treat pending test issues or PRs as QA sign-off. |
| Scrum Master | [#190–#194](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/190): planning, mid-sprint check, release checklist/demo, peer evaluations, final review/retrospective. | #190 is In Review with PR #250 linked; #191–#194 are Todo. The Scrum Master confirmed the existing assignments as team-approved. This PR changes no assignees. |

## Current issue and PR evidence

- The 30-task baseline is [#140–#145](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/140), [#154–#161](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154), [#168–#172](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/168), [#179–#184](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/179), and [#190–#194](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/190). These existing issues and their acceptance criteria were verified; no task issues or milestone entries were duplicated.
- [PR #225](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/225) and [PR #226](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/226) are merged. Their database verification and `HOPE migrations / verify` checks passed in the recorded CI runs.
- [PR #228](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/228) is merged for #142. Its `HOPE migrations / verify` check passed. The report queries are completed at the database layer; application/report tests remain in #181 and related Developer work.
- [PR #241](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/241) is open with changes requested for #172. Keep the issue and PR card visible as active work, not complete.

## Workbook schedule

Sprint Days 1–5 correspond to Week 7; Days 6–10 correspond to Week 8. Workbook due days are relative sprint days, not calendar deadlines or estimates of task start dates.

| Sprint day | Workbook tasks / issues |
| ---: | --- |
| 1 | S4-SM-01 planning notes and board (#190). |
| 2 | S4-DBA-01 sales amounts/totals (#140); S4-UIX-01 Sales entry/line-item wireframes (#168). |
| 3 | S4-DEV-01 Sales list and new-sale header (#154); S4-UIX-02 payment/balance wireframes (#169). |
| 4 | S4-DBA-02 payment-balance view (#141); S4-UIX-03 reports/audit-viewer screens (#170). |
| 5 | S4-DBA-03 report queries (#142); S4-DEV-02 sale details/price-as-of-date (#155); S4-UIX-04 mockups/handoff (#171); S4-TST-01 sale/price tests (#179); S4-SM-02 mid-sprint check (#191). |
| 6 | S4-DBA-04 audit-log query (#143); S4-DEV-03 payments (#156); S4-DEV-04 Reports part 1 (#157). |
| 7 | S4-DBA-05 Sales child-delete checks (#144); S4-DEV-05 Reports part 2 (#158); S4-DEV-06 balances (#159); S4-TST-02 payment/balance tests (#180). |
| 8 | S4-DEV-07 Sales soft-delete/restore (#160); S4-TST-03 report tests (#181); S4-TST-04 end-to-end test (#182); S4-SM-03 release checklist/demo (#192). |
| 9 | S4-DBA-06 final DB review (#145); S4-DEV-08 audit viewer (#161); S4-UIX-05 final UI review (#172); S4-TST-05 regression (#183); S4-TST-06 sign-off (#184); S4-SM-04 peer evaluations (#193). |
| 10 | S4-SM-05 final review, retrospective, and project report (#194). |

## Proposed cross-role sequencing

These dependencies are derived from issue descriptions and the workbook. They are sequencing guidance, not new technical or permission rules; confirm handoffs with the assigned owners.

| Upstream work | Follow-on work | Sequencing note |
| --- | --- | --- |
| DBA #140 sales amounts/totals (merged) | Developer #155, #157–#158; Tester #179, #181–#182 | Consume the shared effective-price calculation. Preserve unresolved-price visibility; do not substitute today's price for a historical sale. |
| DBA #141 balance view (merged) | Developer #159; Tester #180, #182 | Use the approved view for derived sale totals and active linked payments. Keep application-level payment allocation rules explicit. |
| DBA #142 report queries / PR #228 | Developer #157–#158; Tester #181 | Review/merge and verify query contracts before reports and report tests depend on them. |
| DBA #143 audit query + UI/UX #170–#171 | Developer #161; release/demo #192 | Confirm available audit fields with the DBA; do not display credentials, tokens, password hashes, or unapproved sensitive values. |
| DBA #144 delete checks | Developer #160; Tester #183–#184 | Verify Sales soft-delete behavior with detail/payment child rows; preserve records and history. |
| UI/UX #168–#171 | Developer #154–#161; Tester #179–#182 | Deliver handoff materials before the related screen implementation and test acceptance. |
| Developer #154–#160 | Tester #179–#183 | Test sale entry, line items, price-as-of-date, payments, balances, and deletion after integrated implementation is available. |
| Reports/DB queries #142 and Developer #157–#158 | Tester #181–#183 | Verify all seven reports, filters, per-report access, and Print/Save as PDF against source data. |
| Integrated S4 work | Tester #182–#184; Scrum Master #192–#194 | End-to-end and regression evidence precedes final sign-off, release checklist, and retrospective. |

## Decisions and risks to track

| Risk / unresolved requirement | Decision-maker or owner | Current handling |
| --- | --- | --- |
| P0 schema-reconciliation blocker [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) remains open outside the Sprint 4 task set. | Project Owner with assigned DBA and dependent Developers | Keep it in its existing milestone and track it as a cross-sprint dependency. Do not move milestones or modify Main without team approval and the issue’s required DEV validation. |
| Payment allocation, unallocated customer-level payments, overpayments, and payment-action rights are not all settled by the current UI/test issues. | Project Owner/team; DBA for database behavior | #141 defines the balance view’s handling of linked Active payments, unlinked payments, and negative balances. #169/#180 still require confirmation of application input/authorization behavior. Resolve before implementation/test sign-off; do not invent a payment right or silently clamp balances. |
| Per-report access rules and the audit viewer’s permitted fields must match approved policy and the actual audit schema. | Project Owner and DBA | Keep report-specific rights from #157/#158/#181 and DBA-confirmed audit fields from #143 authoritative. Flag unresolved mappings; do not add rights or expose sensitive fields by assumption. |
| Sprint 4 has no calendar due date or recorded capacity baseline. | Scrum Master and team | Use Weeks 7–8 and Days 1–10 as relative workbook timing only. Approve actual dates/capacity before publishing a calendar forecast. |
| The linked PR #241 has requested changes. Its separate Project Board card was initially Todo while #172 was In Progress. | Scrum Master / issue owner | Reconciled the PR card to In Progress; keep #172 active until the requested changes and review are resolved. |

## Board and ownership update

The existing [Sprint 4 board view](https://github.com/users/SKCuarte/2BSIT-2_AltF4Project/projects/1/views/9) already contained all 30 task issues and the linked PR #241 card. The existing GitHub assignments were confirmed by the Scrum Master as team-approved; this PR preserves them and adds no assignees. The Sprint 4 milestone has no due date. No new issue, milestone, or project board was created.

The existing board has 31 items: 30 task issues plus the separate PR #241 card. The initial snapshot had six Done, two In Progress, and 23 Todo. PR #241 had changes requested while its card was Todo, so this review moved its card to In Progress. After PR #228 merged and PR #250 was opened, the board showed seven Done, three In Progress, and 21 Todo. The existing #190 card is linked to PR #250 and is now In Review. The verified post-update board has 31 items: seven Done, two In Progress, one In Review, and 21 Todo. No duplicate card was created.

## Evidence limits

- The workbook provides relative sprint days, not calendar dates, a capacity baseline, or an approved schedule forecast.
- Issues #169/#180 explicitly leave payment behavior or access decisions to confirmation. This plan tracks those open points but does not decide them.
- `S4-DBA-03` PR #228 has merged and its `verify` check passed. Application-level report tests in #181 and related Developer work remain outstanding.
- The task descriptions, existing assignments, milestone, and Project Board were checked on December 9, 2026. Preserve current issue assignments; the Scrum Master confirmed them for this planning snapshot.
