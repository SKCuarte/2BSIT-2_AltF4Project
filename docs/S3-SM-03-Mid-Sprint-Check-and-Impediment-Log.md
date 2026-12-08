# Sprint 3 Progress Check and Impediment Log

- **Reviewed:** December 9, 2026
- **Evidence basis:** Live [Sprint 3 Project Board](https://github.com/users/SKCuarte/projects/1/views/8), Sprint 3 milestone issues, and linked pull requests, checked December 9, 2026 after draft PR #247 was opened.
- **Check-in limitation:** No team meeting notes or check-in comments are recorded on [issue #187](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/187). This is an evidence-based progress audit, not a claim that a live team meeting occurred.

## Progress by role

The Sprint 3 milestone contains 30 planned Sprint 3 task issues plus three Sprint 2 carryovers. GitHub issue state shows 16 task issues closed and 17 open. The live board has 43 cards (33 task issues plus 10 linked pull requests): 26 Done, 4 In Progress, 2 In Review, and 11 Todo. Done includes pull-request cards; do not report all 26 as completed tasks. An open issue is not automatically blocked or in progress.

| Role | Completed / open work recorded in GitHub |
| --- | --- |
| DB Admin | Sprint 3 issues [#134–#139](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/134) are Done. Carryover [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) is Todo and marked P0 Blocker. |
| Developer | [#146–#150](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/146) are Done; [#151–#153](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/151) are Todo for Job History, the employee timeline, and job-history/salary visibility. |
| UI/UX Designer | [#163–#167](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/163) are Done. |
| Tester | [#173](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/173) and [#174](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/174) are In Progress with PRs [#234](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/234) and [#235](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/235); #173 is unassigned. [#175–#178](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/175) are Todo. Carryovers [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) and [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) are In Progress and Todo respectively. |
| Scrum Master | [#185](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/185) and [#186](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/186) are In Review with PRs [#245](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/245) and [#246](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/246). Issue #187 is In Progress with draft PR [#247](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/247) linked; [#188](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/188) and [#189](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/189) are Todo. |

## Impediment log

| ID | Impediment and impact | Owner / dependency | Status and next action |
| --- | --- | --- | --- |
| IMP-S3-01 | The canonical Main Supabase schema is unresolved against the professor's HopeDB SQL, Student Guide, and repository migrations. Dependent work must not assume these schemas agree. Tracked by [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200). | DBA assignee `johnelijah0322-dev`; coordinate the decision with the project owner and dependent developers. | **Todo on the live board; P0 Blocker.** Complete the schema comparison, obtain the canonical-schema decision, prepare a forward-only migration or approved mapping, and validate it in DEV with synthetic data. Do not modify Main. Keep dependent work blocked until the decision and validation evidence are recorded on #200. |
| IMP-S3-02 | Customer/Product soft-delete and restore verification still requires live trigger, audit, child-retention, and browser checks. Tracked by [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105). | Tester assignee `morninglazaro644-art`; depends on a suitable stable DEV schema, so coordinate with #200. | **In Progress on the live board; P1.** Run the remaining checks only with synthetic data in an isolated DEV/test database and attach the evidence to #105. Never use Production data. |
| IMP-S3-03 | Sprint 2 QA bug verification is not signed off. Tracked by [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109). | Tester assignee `morninglazaro644-art`. | **Todo on the live board; P1.** Finish the remaining verification, file only reproducible defects, and retest fixes. No confirmed defects is not QA sign-off. |

Other open issues are recorded as open work only; no blocker status is inferred without explicit GitHub evidence. The board has no separate Blocked column, so #200's explicit P0 Blocker label and dependency must remain visible.

## Decisions, risks, and plan changes

- Sprint 3's documented goal remains the Human Resources work in the workbook. The plan in PR #245 lists no calendar due date; do not infer one from sprint-day numbers.
- PR #246 records the team-approved carryover of #105, #109, and #200, retaining their owners, priorities, and status. No later plan change or new team decision was found in the GitHub records reviewed for this audit.
- No meeting decision is attributed to the team because issue #187 has no recorded check-in notes or comments as of this review.
- Keep #200 escalated as P0. Do not treat other Todo work as blocked unless its issue or the team records a dependency.

## Project Board evidence

The live owner board view currently shows 43 items: 33 task issues and 10 linked pull-request items; 26 Done, 4 In Progress, 2 In Review, and 11 Todo. Done includes PR cards; it is not a count of completed tasks. Project Board workflow status must not be conflated with GitHub issue open/closed state.

The repository's existing Sprint 3 board is [the Sprint 3 view](https://github.com/users/SKCuarte/projects/1/views/8); no duplicate board or task card was created. Issue #187 is already on the board, In Progress, and linked to draft PR #247. After the PR is marked ready for review, move the existing card to In Review and record the resulting board counts here.
