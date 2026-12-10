# Sprint 3 Planning Notes and Board

- **Planning review:** December 9, 2026
- **Approved source:** `Hope Sprint Task(1).xlsx`, Task Plan sheet
- **Workbook sprint window:** Weeks 5-6, Sprint Days 1-10
- **Calendar dates:** Not specified in the workbook; Sprint 3 milestone has no due date.

## Sprint goal

Deliver and validate the Human Resources work in the workbook: Department and Job management, Employee management, Job History and the employee timeline, and salary/job-history visibility under the existing `JOBHISTORY_VIEW` policy. Coordinate database, UI/UX, development, and testing work without introducing new permission or schema rules.

This goal summarizes the workbook's task scope; it is not a new product or policy decision.

## Scope and current status

| Workstream | Sprint 3 issues | Planned deliverables |
|---|---|---|
| DBA | [#134](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/134), [#135](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/135), [#136](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/136), [#137](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/137), [#138](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/138), [#139](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/139) | Current-job/department query; Job History date validation; employee-account link; child-delete checks; HR demo data; indexes and backup/restore script. |
| Developer | [#146](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/146), [#147](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/147), [#148](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/148), [#149](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/149), [#150](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/150), [#151](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/151), [#152](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/152), [#153](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/153) | Department and Job CRUD; Employee list, create/edit, and soft-delete/restore; Job History changes; employee profile/timeline; existing-right enforcement for salary/history. |
| UI/UX | [#163](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/163), [#164](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/164), [#165](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/165), [#166](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/166), [#167](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/167) | Department/Job and Employee/profile wireframes; job timeline design; hi-fi handoff; usability review of implemented screens. |
| Tester | [#173](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/173), [#174](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/174), [#175](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/175), [#176](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/176), [#177](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/177), [#178](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/178) | Department/Job, Employee, Job History, and authorization tests; Sprints 1-2 regression; bug reports and fix verification. |
| Scrum Master | [#185](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/185), [#186](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/186), [#187](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/187), [#188](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/188), [#189](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/189) | Sprint planning and carryover decision; mid-sprint check; velocity and Sprint 4 risk register; review and retrospective. |

The existing [Sprint 3 Project Board](https://github.com/users/SKCuarte/projects/1/views/8) and Sprint 3 milestone already contain all 30 task issues. No new board or duplicate task issues were created. The December 9 snapshot was captured before this PR was opened and before #185 moved from Todo: 15 task issues were closed and 15 remained open. The filtered board showed 40 items: 30 task issues plus 10 linked pull-request items. Its columns showed 25 Done, two In Progress, 13 Todo, and zero In Review. The 25 Done items therefore must not be reported as 25 completed task issues.

After this PR was opened, #185 was moved to In Review and its board card linked to [PR #245](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/245). At the follow-up snapshot, the board still showed 40 items (30 task issues and 10 pull-request items): 25 Done, three In Progress, one In Review, and 11 Todo. No duplicate project item was added for this PR.

The Sprint 3 task rows in the workbook still say `Not started`, while GitHub shows 15 closed and 15 open issues. Use the milestone issues and linked PRs for current execution status; the workbook status cells need reconciliation at a team check-in.

## Schedule and planned deliverables

The workbook schedules Sprint 3 in Weeks 5-6, across ten sprint days. It does not provide calendar dates. The table preserves its due-day sequence; owners should confirm actual working dates and capacity before treating these as calendar commitments.

| Sprint day | Workbook tasks and issue IDs |
|---:|---|
| 1 | S3-SM-01 (#185): planning notes and board. |
| 2 | S3-DBA-01 (#134), S3-DEV-01 (#146), S3-UIX-01 (#163): current-job/department data, Department list/CRUD, and Department/Job wireframes. |
| 3 | S3-DEV-02 (#147), S3-UIX-02 (#164), S3-TST-01 (#173), S3-SM-02 (#186): Job CRUD, Employee/profile wireframes, Department/Job test cases, and Sprint 2 carryover decision. |
| 4 | S3-DBA-02 (#135), S3-DEV-03 (#148), S3-UIX-03 (#165): Job History date validation, Employee list, and job timeline design. |
| 5 | S3-DBA-03 (#136), S3-DEV-04 (#149), S3-TST-02 (#174), S3-UIX-04 (#166), S3-SM-03 (#187): employee-account link, Employee form, Employee test cases, hi-fi handoff, and mid-sprint check. |
| 6 | S3-DBA-04 (#137), S3-DEV-05 (#150): child-record delete checks and Employee soft-delete/restore. |
| 7 | S3-DBA-05 (#138), S3-DEV-06 (#151), S3-TST-03 (#175): HR demo data, Job History changes, and Job History tests. |
| 8 | S3-DEV-07 (#152), S3-TST-04 (#176), S3-SM-04 (#188): Employee profile/timeline, salary and per-right tests, and velocity/Sprint 4 risk register. |
| 9 | S3-DBA-06 (#139), S3-DEV-08 (#153), S3-UIX-05 (#167), S3-TST-05 (#177), S3-TST-06 (#178): indexes/backup-restore, history visibility, usability review, regression, and bug verification. |
| 10 | S3-SM-05 (#189): Sprint 3 review and retrospective. |

Weeks 5 and 6 correspond to Days 1-5 and Days 6-10 respectively in the workbook. No replacement calendar dates or milestone due date are inferred.

## Proposed cross-role sequencing

These are proposed dependencies derived from the task descriptions, not new technical requirements. Test-case drafting may start on the workbook's due days; execution and sign-off depend on the matching database and implementation work being available. Confirm handoffs with role owners and record formal issue dependencies only if the team agrees.

| Upstream work | Follow-on work | Sequencing note |
|---|---|---|
| UI/UX #163 and #164; timeline design #165; handoff #166 | Developer #146-#153 | Use the approved wireframes and handoff for their matching screens. The workbook overlaps some design and development due days, so owners should agree on early handoffs rather than assume the listed due day is a start date. |
| DBA #134 current-job/department query | Developer #152 profile/timeline | Confirm the query/view contract before the profile consumes current-job data. |
| DBA #135 effective-date validation | Developer #151 and Tester #175 | Validate the approved date rule before implementation acceptance and test sign-off. |
| DBA #137 child-record delete checks | Developer #150 and Tester #173-#174 | Preserve related records and verify the existing soft-delete policy; do not introduce physical deletion. |
| DBA #138 demo data | Tester #173-#176 | Use synthetic records for repeatable Department, Job, Employee, Job History, and permission testing. |
| Developer #146-#147 | Tester #173 | Test Department and Job after their list/CRUD implementation is available. |
| Developer #148-#150 | Tester #174 | Test Employee list, form, and soft-delete/restore after implementation. |
| Developer #151-#152 | Tester #175 | Test Job History and the profile timeline after implementation. |
| Developer #153 and approved Task 7 policy | Tester #176 | Do not finalize permission expectations until the policy decision is approved. |
| Integrated Sprint 3 changes | Tester #177-#178 and UI/UX #167 | Run regression and usability review on the integrated screens; track any defects through #178 and linked issues. |
| Scrum Master #186 and team decision | Any Sprint 2 carryover added to Sprint 3 | Do not move carryover issues into the Sprint 3 milestone or board until the team agrees. |

## Issue review, board, and ownership

- The 30 task issues are present in the existing Sprint 3 board and milestone. The board also includes linked PR cards, which account for the difference between 30 task issues and 40 matching board items.
- The issue descriptions were reviewed across all five workstreams. The closed Employee form issue [#149](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/149) now contains a completion summary and a blank Objective heading rather than acceptance criteria. Its merged [PR #237](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/237) contains a tester checklist and verification evidence. This is recorded as a historical issue-description gap; the closed issue was not reopened or edited.
- The workbook's assignee cells are blank. The Scrum Master confirmed that current GitHub assignments were made later to the intended role owners. Those existing assignments are preserved; no new assignees were added. Tester issue #173 remains unassigned pending owner confirmation.
- No Sprint 2 carryover was moved as part of this planning record. Issues #105, #109, and #200 remain in the Sprint 2 milestone until the team makes the decision required by #186.

## Risks and decisions to track

| Risk or unresolved decision | Owner / decision-maker | Current handling |
|---|---|---|
| Sprint 3 has no calendar dates or milestone due date; workbook timing is only Weeks 5-6 and Sprint Days 1-10. | Scrum Master and team | Confirm actual working dates and capacity before updating milestone dates or publishing a forecast. |
| Workbook progress cells say `Not started` despite 15 closed Sprint 3 issues. | Scrum Master and task owners | Reconcile workbook progress with the GitHub milestone and linked PR evidence; do not use the stale cells as the current status. |
| Sprint 2 work #105, #109, and P0 blocker #200 remains open. | Scrum Master and team; DBA for schema work | Decide relevance, priority, and dependencies in #186. Do not silently carry these into Sprint 3. |
| Workbook says `app_user.empno`, while closed issue #136 and merged [PR #221](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/221) use the current schema's `app_user.employee_id` and explicitly reject a duplicate `empno`. | Project Owner and DBA | Keep the implemented schema as-is; obtain confirmation to update the workbook or record the approved deviation. |
| Task 7 grant/revoke and target-role policy remains pending in the [rights approval package](../../requirements/Task-7-Rights-Management-Approval.md); Sprint 3 #153 and #176 depend on approved access expectations. | Project Owner | Keep permission-write rules and unresolved view/restore mappings blocked; do not invent rights or test outcomes. |
| Closed issue #149 lacks acceptance criteria in its current body. | Scrum Master | Preserve the merged PR's test checklist as evidence and avoid rewriting the closed issue without team approval. |

## Evidence and limits

- The team-provided `Hope Sprint Task(1).xlsx`, Task Plan sheet, supplies role, week, task, and sprint-day sequencing. Its Sprint 3 status cells have not been updated to match GitHub.
- The [Sprint 3 Project Board](https://github.com/users/SKCuarte/projects/1/views/8) is the existing board view; no duplicate board was created.
- The Student Guide and current repository policy documents govern business behavior. Unresolved policy decisions remain explicit blockers rather than assumed requirements.
- This planning record does not change milestones, due dates, existing assignees, or Sprint 2 carryover status. Those changes require the team decisions recorded above.
