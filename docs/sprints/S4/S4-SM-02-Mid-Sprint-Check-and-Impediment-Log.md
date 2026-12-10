# Sprint 4 Progress Check and Impediment Log

> **Draft — GitHub evidence only.** No Sprint 4 check-in notes or comments were recorded on issue #191 when this draft was prepared. This report does not claim that a team meeting occurred or that any proposed next step was team-agreed.

- **Evidence snapshot:** December 9, 2026 (Sprint 4 milestone, Project Board, issues, and linked PRs).
- **Sprint plan:** [Sprint 4 planning PR #250](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/250), based on the approved Task Plan sheet in `Hope Sprint Task(1).xlsx`.
- **Check-in issue:** [#191](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/191).
- **Board:** [Hope ERP - Sprint Board, Sprint 4 view](https://github.com/users/SKCuarte/2BSIT-2_AltF4Project/projects/1/views/9).

## Sprint goal and progress snapshot

The workbook goal is to deliver and validate Sprint 4’s Sales, Payments, and Reports work: date-effective sales totals, sale/detail entry, payment balances, seven reports, audit viewing, and cross-module testing. Sprint 4 is planned for Weeks 7–8 / Sprint Days 1–10; no calendar due date is recorded.

The 30 planned Sprint 4 task issues currently show **7 Done, 2 In Progress, 2 In Review, and 19 Todo**. The Sprint 4 Project Board contains 31 cards because it also includes the separate PR #241 card: **7 Done, 3 In Progress, 2 In Review, and 19 Todo**. These are workflow states, not proof that the team held a mid-sprint meeting.

| Workstream | Completed / active / remaining work in the board snapshot |
| --- | --- |
| DB Admin | #140–#142 are Done. PRs #225 and #226 are merged; PR #228 for #142 is also merged. #143–#145 are Todo. |
| Developer | #154–#161 are Todo. |
| UI/UX Designer | #168–#171 are Done. #172 is In Progress with PR #241, which has changes requested. |
| Tester | #179–#184 are Todo. No Sprint 4 Tester issue is closed; do not treat planned or open test work as sign-off. |
| Scrum Master | #190 is In Review with PR #250. #191 is In Progress with draft PR #251 linked. #192 is In Review but has no linked PR visible; #193–#194 are Todo. |

Issue #200 is a separate cross-sprint P0 schema blocker in the Sprint 3 milestone, not part of the 30-task Sprint 4 denominator. It remains open and Todo, assigned to `johnelijah0322-dev`.

## Impediment and risk log

| ID | Impact and linked work | Owner / dependency | Current status and next action |
| --- | --- | --- | --- |
| IMP-S4-01 | P0 schema reconciliation remains open in [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200). It may affect confidence in schema-dependent integration and verification, but no specific remaining Sprint 4 task is asserted blocked by this snapshot. | DBA assignee `johnelijah0322-dev`; canonical-schema decision belongs with the Project Owner and team. | **Open; P0; Todo in its current tracking record.** Continue the comparison and DEV validation required by #200. Do not modify Main or move the issue into Sprint 4 without a team decision. Confirm which remaining DBA/Developer/Tester work depends on it. |
| IMP-S4-02 | Final UI consistency review [#172](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/172) remains active; [PR #241](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/241) has changes requested. The reviewer asked for separate follow-up issues for the No Access page contrast issue and the System Settings navigation/access mismatch. | UI/UX assignee `marlgembarozo`; coordinate with the relevant Developer and Scrum Master for follow-up issue ownership. | **In Progress / changes requested.** Address the review feedback, create and link the requested follow-up issues, and keep #172 active until the PR is resolved. |
| IMP-S4-03 | Payment flow decisions are not fully settled across [#169](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/169) and [#180](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/180): application behavior for unallocated payments, overpayments, inactive records, and payment authorization needs confirmation. | Project Owner and team; DBA confirms database behavior, Developer and Tester implement/verify only after policy is clear. | **Decision pending.** #141 defines the balance view’s treatment of active linked payments, negative balances, and unlinked payment records. Confirm the application/input and authorization rules before completing payment implementation and tests; do not invent a payment right. |
| IMP-S4-04 | Report-specific rights and the audit viewer’s allowed fields depend on approved policy and the actual audit schema (#143, #157–#158, #170, #181). | Project Owner and DBA; Developer/UI/UX/Tester follow the confirmed mapping. | **Open dependency.** Confirm the report-right mapping and DBA-approved audit fields before implementation/design/test sign-off. Never expose credentials, tokens, password hashes, or other unapproved sensitive values. |
| IMP-S4-05 | The board shows #192 Release checklist/demo script as In Review, but no linked PR is visible in the Sprint 4 board or open PR list. This may overstate review progress. | #192’s existing Scrum Master assignees; confirm with the task owner. | **Status needs verification.** Confirm whether a report PR exists and link it; otherwise update the board status to match the actual work. Do not treat #192 as complete based only on the In Review column. |

The board has no separate Blocked column. Todo work is not automatically blocked; this log marks only the explicit P0 issue and policy/review dependencies above.

## Check-in notes, decisions, and plan changes

- Issue #191 has no recorded comments or check-in notes. No Sprint 4 meeting date, attendee list, decisions, or plan changes were found in the records reviewed.
- PR #250 documents the workbook-based plan. Its relative sprint days are not calendar commitments; the Sprint 4 milestone has no due date.
- No new carryover, changed assignment, new calendar deadline, or technical/permission decision is inferred in this report.
- The Scrum Master confirmed the existing Sprint 4 issue assignments as team-approved; this report changes no assignees.

## Proposed follow-up prompts — confirmation required

These are evidence-based prompts for the check-in, not agreed action items. Confirm each owner, due point, and status with the team before replacing this section with decisions.

| Proposed discussion / next step | Suggested owner based on current records | Due point | Current status |
| --- | --- | --- | --- |
| Confirm whether #200 affects any remaining Sprint 4 task and record the dependency/exit evidence on #200. | Project Owner with DBA and dependent task owners | Before any dependent work is marked unblocked; calendar date not recorded | #200 remains P0 / Todo. |
| Resolve PR #241’s requested changes and create/link the reviewer-requested follow-up issues. | UI/UX owner with Developer/Scrum Master | Before #172 is closed; calendar date not recorded | PR #241 is open with changes requested. |
| Confirm payment allocation, overpayment, inactive-record, and payment authorization behavior before #156/#180 acceptance. | Project Owner/team, with DBA and Developer | Before payment-flow tests/sign-off; calendar date not recorded | Decision pending in #169/#180. |
| Confirm the report-right mapping and approved audit fields before report/audit test sign-off. | Project Owner/DBA with Developer and Tester | Before #181/#184 sign-off; calendar date not recorded | Decision evidence not present in the records reviewed. |
| Record actual check-in feedback and replace proposed prompts with team-agreed decisions/action owners/status. | Scrum Master with team | Before marking #191 complete | No meeting record exists on #191; this PR remains a draft pending confirmation. |

## Board update

The existing [Sprint 4 board](https://github.com/users/SKCuarte/2BSIT-2_AltF4Project/projects/1/views/9) contains the Sprint 4 issues; no duplicate board or task card was created. The #191 card is In Progress and linked to draft PR #251. The live board has 31 cards: 7 Done, 3 In Progress, 2 In Review, and 19 Todo. #192 is also In Review but has no linked PR visible; its owner should confirm the correct status/link. Keep #191 In Progress and this PR in Draft until the actual check-in and decision confirmations are recorded.

## Evidence limits

- The GitHub issue/PR and owner-board records support this snapshot but do not prove a live team review occurred.
- PR #228 is merged and its required `verify` check passed; the application-level Report tests in #181 and related feature work are still Todo.
- The workbook’s schedule is relative sprint-day timing, not a calendar schedule. No dates, capacities, or new team commitments are inferred.
