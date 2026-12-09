# Sprint 2 Review and Retrospective

**Review date:** December 9, 2026

**Sprint 2 milestone due date:** November 24, 2026

**Evidence snapshot:** Sprint 2 GitHub milestone and Project Board, December 9, 2026

## Executive summary

Sprint 2 did not finish by its milestone due date and remains **incomplete**. At the evidence snapshot, 23 of 31 milestone issues were closed (74%), and eight remained open. The project board showed 23 Done, four In Progress, two Todo, and two In Review. The board's overall project status is Off track.

The team merged 25 Sprint 2 pull requests across the DBA, Developer, Tester, and UI/UX workstreams. This PR count measures merged code and QA work; it is not the same as the number of closed issues. The five Scrum Master issues remain open; their documentation work is in progress or awaiting review.

Three delivery or QA issues require additional work: live DEV verification (#105), final bug verification and QA sign-off (#109), and the P0 schema reconciliation blocker (#200). They are recorded below as carry-forward work for the next planning window. No new milestone due date, team capacity, or formal milestone reassignment has been approved, so none is asserted here.

## Sprint 2 scorecard

| Workstream | Issues closed / total | Issues still open | Merged Sprint 2 PRs |
|---|---:|---:|---:|
| Scrum Master | 0 / 5 | 5 | 0 |
| DBA | 6 / 6 | 0 | 6 |
| Developer | 8 / 8 | 0 | 8 |
| Tester | 4 / 6 | 2 | 6 |
| UI/UX | 5 / 5 | 0 | 5 |
| **Total** | **23 / 31** | **8** | **25** |

The 23 closed issues are DBA [#84](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/84), [#85](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/85), [#86](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/86), [#87](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/87), [#88](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/88), [#89](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/89); Developer [#90](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/90), [#91](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/91), [#92](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/92), [#93](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/93), [#94](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/94), [#95](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/95), [#96](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/96), [#97](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/97); Tester [#103](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/103), [#104](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/104), [#106](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/106), [#108](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/108); and UI/UX [#110](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/110), [#111](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/111), [#112](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/112), [#113](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/113), and [#114](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/114).

The merged-PR count and workstream breakdown are documented in the [Sprint 2 velocity and burndown report PR #242](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/242). Tester PRs include partial testing and triage work; they do not mean all live QA acceptance criteria have passed.

## Open issues and disposition

| Issue | Snapshot status | Evidence and remaining work | Disposition |
|---|---|---|---|
| [#98 – Sprint 2 planning notes and board](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/98) | In Progress | Planning proposal is in open [PR #238](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/238). Its six-calendar-day schedule is explicitly described as a proposal, not a verified team schedule or recorded decision. | Complete review and merge the planning record before closing. Do not treat its proposed dates as approved. |
| [#99 – Follow up Sprint 1 retro actions](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/99) | In Progress | Follow-up record is in open [PR #239](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/239). The Scrum Master confirmed the DBA-to-Developer handoff and DEV validation, but the PR notes that no supporting artifact was linked. | Complete review and merge; retain the evidence limitation and add a supporting record when available. |
| [#100 – Mid-sprint check and impediment log](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/100) | In Progress | Progress audit is in open [PR #240](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/240). | Complete review and merge the audit before closing. |
| [#101 – Update velocity and burndown](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/101) | In Review | Report is in open [PR #242](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/242). Its December 3 target has passed, and no replacement Sprint 3/4 dates or team capacity are approved. | Finish review and merge. Re-baseline dates and capacity before making a new forecast; do not claim the old target is on track. |
| [#102 – Sprint 2 review and retrospective report](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/102) | In Review | This report is submitted for review in [PR #243](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/243). | Close after peer review and merge. |
| [#105 – Soft delete/restore tests](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) | In Progress | Live DEV database and browser verification remain outstanding. Production data must not be used for testing. | Carry forward to the next planning window for DEV verification; keep dependent checks blocked until the schema is ready. |
| [#109 – Bug reports and fix verification](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) | Todo | [PR #220](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/220) records triage with no confirmed defect, but explicitly does not provide final QA sign-off. | Carry forward for retests and tester sign-off; do not equate the triage result with completion. |
| [#200 – Reconcile Main Supabase schema](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) | Todo | P0 blocker opened December 5, after the Sprint 2 due date. It requires a canonical schema decision and successful DEV validation before dependent work proceeds. | Carry forward as P0 into the next planning window. Resolve and validate the schema before unblocking dependent work. |

The carry-forward dispositions above are recorded for Sprint 2 closeout. They do **not** change issue milestones or create new due dates; those changes remain pending an approved schedule and capacity re-baseline. The five Scrum Master issues are documentation/review closeout work, not feature-completion evidence.

## Review findings

### What went well

- The team closed 23 milestone issues and merged 25 Sprint 2 PRs across four delivery and QA workstreams.
- All six DBA issues, all eight Developer issues, and all five UI/UX issues in the milestone are closed.
- The migration-numbering conflict was corrected in merged [PR #197](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/197), and the migration checks were updated.
- The DBA-to-Developer handoff and DEV validation were confirmed by the Scrum Master in the Sprint 1 follow-up record. The linked supporting artifact is still missing, so this is recorded as a confirmation rather than independently verifiable evidence.

### What needs improvement

- Sprint 2 missed its November 24 milestone date, and the remaining work has no approved replacement dates or capacity baseline.
- The P0 schema blocker was raised after the milestone due date and remains unresolved. It must be resolved before dependent work can be reliably validated.
- Live DEV/browser verification and final QA sign-off are incomplete. A merged triage report with no confirmed defects is not equivalent to completed QA.
- The planning PR's six-day schedule was not a verified decision. No story-point estimate baseline or dated daily burndown history is available in the evidence reviewed, so point-based velocity and historical daily burndown cannot be reported.
- PR/task-ID discipline is only partially evidenced in the retrospective follow-up. The migration correction in PR #197 demonstrates remediation, not proof that future numbering conflicts are prevented.

## Recommended next actions

| Action | Suggested owner | Completion evidence |
|---|---|---|
| Approve Sprint 3/4 dates and team capacity before issuing a new forecast. | Scrum Master and team | Recorded planning decision and updated milestone dates. |
| Reconcile the canonical schema and validate it in DEV before unblocking dependent work. | DBA, with Developer validation | Approved schema decision and successful DEV validation linked from #200. |
| Complete soft-delete/restore verification in DEV, then retest reported issues and record QA sign-off. | Tester, with Developer support | Test evidence and sign-off on #105 and #109; no production data used. |
| Finish peer review and merge the Sprint 2 Scrum Master records. | Assigned reviewers and Scrum Master | Merge PRs [#238](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/238), [#239](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/239), [#240](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/240), [#242](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/242), and [#243](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/243); update the corresponding issues. |
| Record estimates, dated progress snapshots, and migration ownership/reservations during the next sprint. | Whole team, coordinated by Scrum Master and DBA | Approved sprint baseline, regular dated updates, and migration checks before merge. |

## Evidence and limits

- [Sprint 2 Project Board](https://github.com/users/SKCuarte/projects/1/views/5) filtered to the Sprint 2 milestone; status categories are workflow columns and are distinct from GitHub issue open/closed state.
- The Sprint 2 milestone due date and issue closure state were checked on December 9, 2026.
- The merged PR count and its limitations are detailed in [PR #242](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/242).
- Open planning, retrospective, progress, velocity, and sprint review records are [PR #238](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/238), [PR #239](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/239), [PR #240](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/240), [PR #242](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/242), and [PR #243](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/243). Their status is pending review/merge.
- The evidence does not establish an approved Sprint 3/4 calendar, replacement capacity, or a formally recorded Sprint 2 goal. No forecast or new due date is inferred.
