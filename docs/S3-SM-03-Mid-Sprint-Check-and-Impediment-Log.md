# Sprint 3 Progress Check and Impediment Log

- **Reviewed:** December 9, 2026
- **Evidence basis:** GitHub Sprint 3 milestone issues, linked pull requests, and the latest board snapshot documented in [PR #246](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/246).
- **Check-in limitation:** No team meeting notes or check-in comments are recorded on [issue #187](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/187). This is an evidence-based progress audit, not a claim that a live team meeting occurred.

## Progress by role

The Sprint 3 milestone contains 30 planned Sprint 3 task issues plus three Sprint 2 carryovers. GitHub issue state shows 16 task issues closed and 17 open. Issue state is not the Project Board workflow status, and an open issue is not automatically blocked or in progress.

| Role | Completed / open work recorded in GitHub |
| --- | --- |
| DB Admin | Sprint 3 issues [#134–#139](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/134) are closed. Carryover [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) remains open and is marked P0 Blocker in the carryover record. |
| Developer | [#146–#150](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/146) are closed; [#151–#153](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/151) remain open for Job History, the employee timeline, and job-history/salary visibility. |
| UI/UX Designer | [#163–#167](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/163) are closed. |
| Tester | [#173–#178](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/173) remain open. Issue #173 is unassigned in GitHub. Carryovers [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) and [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) also remain open. |
| Scrum Master | [#185–#189](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/185) remain open. PR [#245](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/245) covers #185 and PR [#246](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/246) covers #186; both PRs are open and require review. Issue #187 was still Todo when this audit began. |

## Impediment log

| ID | Impediment and impact | Owner / dependency | Status and next action |
| --- | --- | --- | --- |
| IMP-S3-01 | The canonical Main Supabase schema is unresolved against the professor's HopeDB SQL, Student Guide, and repository migrations. Dependent work must not assume these schemas agree. Tracked by [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200). | DBA assignee `johnelijah0322-dev`; coordinate the decision with the project owner and dependent developers. | **Open; P0 Blocker; Todo in the latest documented board snapshot.** Complete the schema comparison, obtain the canonical-schema decision, prepare a forward-only migration or approved mapping, and validate it in DEV with synthetic data. Do not modify Main. Keep dependent work blocked until the decision and validation evidence are recorded on #200. |
| IMP-S3-02 | Customer/Product soft-delete and restore verification still requires live trigger, audit, child-retention, and browser checks. Tracked by [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105). | Tester assignee `morninglazaro644-art`; depends on a suitable stable DEV schema, so coordinate with #200. | **Open; P1; In Progress in the carryover record.** Run the remaining checks only with synthetic data in an isolated DEV/test database and attach the evidence to #105. Never use Production data. |
| IMP-S3-03 | Sprint 2 QA bug verification is not signed off. Tracked by [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109). | Tester assignee `morninglazaro644-art`. | **Open; P1; Todo in the carryover record.** Finish the remaining verification, file only reproducible defects, and retest fixes. No confirmed defects is not QA sign-off. |

Other open issues are recorded as open work only; no blocker status is inferred without explicit GitHub evidence. The board has no separate Blocked column, so #200's explicit P0 Blocker label and dependency must remain visible.

## Decisions, risks, and plan changes

- Sprint 3's documented goal remains the Human Resources work in the workbook. The plan in PR #245 lists no calendar due date; do not infer one from sprint-day numbers.
- PR #246 records the team-approved carryover of #105, #109, and #200, retaining their owners, priorities, and status. No later plan change or new team decision was found in the GitHub records reviewed for this audit.
- No meeting decision is attributed to the team because issue #187 has no recorded check-in notes or comments as of this review.
- Keep #200 escalated as P0. Do not treat other Todo work as blocked unless its issue or the team records a dependency.

## Project Board evidence

The latest board snapshot documented in PR #246 showed 43 items: 33 task issues and 10 linked pull-request items; 26 Done, 3 In Progress, 2 In Review, and 12 Todo. These are the last documented counts, not a fresh live count for this audit. Project Board workflow status must not be conflated with GitHub issue open/closed state.

The repository's existing Sprint 3 board is [the Sprint 3 view](https://github.com/users/SKCuarte/projects/1/views/8); no duplicate board or task card should be created. Before this PR, #187 was Todo. Move its existing card to In Review and link this PR after opening it. The issue's public metadata did not expose a project association to this session, so confirm the card and final counts in the owner's authenticated board view and record that result here before merging.
