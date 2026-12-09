# Sprint 3 Review and Retrospective

> **Draft — GitHub evidence only.** No Sprint 3 review or retrospective notes were recorded on issue #189 when this draft was prepared. This report does not claim the team met, endorse proposed lessons as team feedback, or treat proposed actions as agreed.

- **Evidence snapshot:** December 9, 2026 (GitHub issues, merged/open PRs, and the owner Project Board).
- **Sprint plan:** [Sprint 3 planning PR #245](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/245), based on the task workbook.
- **Carryover decisions:** [Sprint 2 carryover PR #246](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/246).
- **Review/retrospective issue:** [#189](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/189).

## Meeting record

| Item | Record |
| --- | --- |
| Sprint | Sprint 3 (planned for Weeks 5–6 / Sprint Days 1–10; no calendar dates or milestone due date are recorded) |
| Meeting date | Not recorded on #189 or in the reviewed repository records |
| Attendees | Not recorded |
| Review/demo | This draft summarizes merged PR and available test evidence. It does not claim a live demo or team review occurred. |
| Retrospective feedback | No attendee feedback or meeting notes were found. The sections below distinguish repository evidence and proposed discussion topics from confirmed team feedback. |

## Sprint goal and completion snapshot

The Sprint 3 goal in PR #245 is to deliver and validate the Human Resources work: Department and Job management, Employee management, Job History and the employee timeline, and salary/job-history visibility under existing authorization rules. The workbook schedules Weeks 5–6 and Sprint Days 1–10 but provides no calendar dates.

The 30 planned Sprint 3 task issues show **16 closed and 14 open (53.3%)** in the December 9 issue snapshot. The Sprint 3 Project Board also contains three Sprint 2 carryover issues and linked PR cards, so its counts are not the same as the 30-task completion count.

| Workstream | Sprint 3 task issues | Closed | Open / remaining |
| --- | --- | ---: | --- |
| DB Admin | #134–#139 | 6 / 6 | None in the planned Sprint 3 set |
| Developer | #146–#153 | 5 / 8 | #151–#153: Job History changes, Employee profile/timeline, and existing-right enforcement |
| UI/UX Designer | #163–#167 | 5 / 5 | None in the planned Sprint 3 set |
| Tester | #173–#178 | 0 / 6 | #173–#178 remain open; PRs #234 and #235 are open/unmerged |
| Scrum Master | #185–#189 | 0 / 5 | #185–#188 have open PRs #245–#248; #189 is the current review/retrospective issue |
| **Total planned tasks** | **30** | **16 / 30** | **14 / 30** |

The three separate Sprint 2 carryovers are not included in the 30-task denominator: #105 is In Progress, #109 is Todo, and #200 is the P0 schema blocker in Todo. Do not count unmerged PRs as completed task issues.

## Completed work and available test evidence

The closed DBA tasks have merged PR evidence in [#217](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/217), [#219](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/219), and [#221–#224](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/221). The completed Developer tasks have merged evidence in [#227](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/227), [#229](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/229), [#230](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/230), [#237](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/237), and [#244](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/244). The five UI/UX tasks have merged evidence in [#207–#209](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/207), [#211](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/211), and [#212](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/212).

The PRs report the following verification; these are their recorded results, not a new integrated Sprint 3 test run:

- PR #227: 399 automated tests passed; production build and TypeScript validation passed.
- PR #237: production build passed; 443 of 445 automated tests passed, with two failures described in the PR as unrelated existing issues.
- PR #244: 166 automated tests and production build reported passed.
- Tester PRs #234 and #235 remain open and unmerged. Their existence is not QA sign-off; tester issues #173–#178 remain open.

## Carryover and incomplete work

| Issue | Board status / priority | Owner and remaining evidence |
| --- | --- | --- |
| [#200 — Main Supabase schema reconciliation](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) | Todo; P0 Blocker | Assigned to `johnelijah0322-dev`. The issue requires a canonical schema decision, a reviewed forward-only mapping/migration plan, and DEV validation before dependent work proceeds. Do not modify Main. |
| [#105 — Customer/Product soft-delete and restore verification](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) | In Progress; P1 | Assigned to `morninglazaro644-art`. Live trigger, audit, child-retention, and browser checks remain; use synthetic data in isolated DEV/test only. Coordinate with #200 on schema readiness. |
| [#109 — Sprint 2 bug reports and fix verification](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) | Todo; P1 | Assigned to `morninglazaro644-art`. Complete remaining verification, file reproducible defects only, and record QA sign-off; no confirmed defects is not sign-off. |
| [#151–#153 — Job History, profile/timeline, and visibility](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/151) | Todo | Assigned Developer work remains open; keep current `JOBHISTORY_VIEW` policy and existing decisions authoritative. |
| [#173–#178 — Sprint 3 QA](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/173) | #173 and #174 In Progress with open PRs; #175–#178 Todo | #173 has no assignee recorded. Complete tests and sign-off; link reproducible defects to #178 and their fix PRs. |

The Sprint 3 Scrum Master issues #185–#188 have open PRs and are In Review. Issue #189 is the current report task. The Board’s workflow state is separate from GitHub issue open/closed state.

## Retrospective findings: evidence, not attendee feedback

### What went well — repository evidence

- All six planned DBA task issues, all five completed Developer tasks, and all five UI/UX tasks are closed with merged PRs.
- PRs include concrete acceptance evidence: Department authorization and CRUD coverage (#227), Employee create/edit and validation evidence (#237), and Employee soft-delete/restore tests (#244).
- The Sprint 3 work was delivered across DBA, Developer, UI/UX, and Tester PRs, with remaining open work visible as issues and board cards.

These are observable delivery facts, not claims about what attendees said during a retrospective.

### What could improve — discussion topics supported by records

- The P0 schema blocker #200 remains open while dependent validation work exists; agree on an explicit dependency handoff and evidence gate.
- Sprint 3 QA issues #173–#178 remain open. Open QA PRs #234 and #235 must be reviewed/merged and do not by themselves establish sign-off.
- No meeting notes were found for either the Sprint 3 mid-sprint check (#187) or this retrospective (#189). Capture decisions and owners during the actual team review.
- The Sprint 3 plan gives relative sprint days but no calendar dates; PR #248 also records that there is no approved velocity unit or dated burndown series. Agree on a schedule/metric before forecasting Sprint 4.

These are evidence-based prompts for the team, not recorded retrospective feedback or approved root-cause findings.

## Proposed follow-up actions — confirmation required

The following candidates are derived from open issues and PR #248. They are **not team-agreed actions**. Confirm/revise each owner, due point, and status during the retrospective before marking this report complete.

| Proposed action | Suggested owner from current GitHub assignments | Proposed due point | Current status / tracking |
| --- | --- | --- | --- |
| Confirm whether #200 remains a Sprint 4 blocker; obtain the schema decision and DEV validation before dependent work resumes. | DBA assignee with Project Owner and affected Developers | Before dependent database/application validation | Open; P0 on #200. Do not change Main. |
| Complete the isolated DEV/test verification and final QA sign-off for #105 and #109. | Tester assignee, with DBA/Developer support for dependencies | Before closing either QA issue; exact calendar date not recorded | #105 In Progress; #109 Todo. |
| Confirm ownership and remaining work for #173–#178; particularly assign or explicitly leave #173 unassigned by team decision. | Tester lead and Scrum Master | At the next planning/checkpoint; calendar date not recorded | #173 unassigned; #174 has open PR #235; #175–#178 Todo. |
| Confirm Sprint 4 dates, capacity, and a team-approved progress/velocity measure before publishing forecasts. | Scrum Master and team | Sprint 4 planning issue #190, before any forecast | No approved dates/capacity/metric found; #190 is open. |
| Record actual retrospective feedback and ratify action owners/due points in this report and on the board. | Scrum Master, with owners confirmed by the team | Before marking #189 complete | Pending the actual team review; this PR remains a draft until confirmed. |

## Project Board and completion state

The existing [Hope ERP - Sprint Board](https://github.com/users/SKCuarte/2BSIT-2_AltF4Project/projects/1) and Sprint 3 milestone are the tracking sources; no duplicate board or cards were created. Before this draft PR was opened, the Sprint 3 view contained 43 cards (33 task issues and 10 linked PRs): 26 Done, 3 In Progress, 4 In Review, and 10 Todo; #189 was Todo and unlinked. After opening draft PR #249, the existing #189 card is In Progress and linked to this PR. The live board now contains 43 cards: 26 Done, 4 In Progress, 4 In Review, and 9 Todo. Keep #189 In Progress and the PR in Draft until the team confirms the actual retrospective feedback and action owners/due points; do not close #189 based on this evidence-only draft.

## Evidence limits

- No Sprint 3 meeting date, attendee list, demo notes, qualitative feedback, or approved follow-up actions were found in #189 or the reviewed project records.
- The owner Project Board and merged/open PR records support the status snapshot, but do not prove that the team discussed or accepted the proposed retrospective actions.
- The Sprint 3 workbook’s calendar dates are unspecified; relative sprint days are not converted into calendar deadlines here.
