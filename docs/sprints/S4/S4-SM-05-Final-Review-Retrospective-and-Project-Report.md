# Sprint 4 Final Review, Retrospective, and Project Report

> **Draft — team action items are not ratified.** The Scrum Master confirms that
> the team discussed assigned tasks and how to complete them. The meeting date,
> attendees, detailed feedback, and agreed action owners/follow-up dates were
> not provided or recorded in the repository. This report does not invent them.
> Keep issue #194 open until the team confirms the action items.

- **Evidence snapshot:** December 10, 2026.
- **Code snapshot:** `main` at `8a6de9d` (the latest repository commit checked).
- **Related issue:** [#194 — Final review, retrospective and project report](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/194).
- **Planning source:** [Sprint 4 planning and board](./S4-SM-01-Sprint-4-Planning-and-Board.md).
- **Testing source:** [S4-TST-06 final test sign-off](../../testing/S4/S4-TST-06-Final-Test-Sign-Off-Report.md) and [S4-TST-05 full regression](../../testing/S4/S4-TST-05-Full-Regression-Report.md).

## Executive summary

Hope, Inc. ERP organizes customer, product, employee, and business data with
role- and permission-based access. Sprint 4's goal was to deliver and verify
date-effective Sales, Payments and balances, seven Reports, and an audit
viewer, while preserving approved access controls.

GitHub shows most Sprint 4 task issues closed. The Sales soft-delete/restore
issue [#160](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/160) and
Superadmin audit-viewer issue
[#161](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/161) remain
open. More importantly, closed Tester issues do not mean QA sign-off: the
Tester’s final report recommends **BLOCKED — QA sign-off is not granted**.
That report predates the current `main` revision, so its test results must be
treated as historical evidence, not as verification of `8a6de9d`.

The retrospective discussion is confirmed, but the available record does not
include detailed team feedback or agreed follow-up owners and dates. Proposed
follow-ups below are clearly marked as unratified. Individual peer evaluations
are not included; no approved anonymized summary was provided.

## Sprint goal and delivered scope

The approved Sprint 4 plan called for date-effective sale-line amounts and
totals, sale entry and detail editing, payment recording and calculated
balances, seven read-only reports, and a Superadmin-only audit viewer. The
planned workstreams and their current GitHub issue state are:

| Workstream | Completed issue links | Current outstanding work | Merged PR evidence |
| --- | --- | --- | --- |
| DB Admin | [#140](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/140), [#141](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/141), [#142](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/142), [#143](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/143), [#144](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/144), [#145](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/145) | None in the planned Sprint 4 DBA issues. Issue closure is tracker status, not proof of live-target approval. | [#225](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/225), [#226](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/226), [#228](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/228), [#254](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/254), [#255](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/255), [#258](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/258) |
| Developer | [#154](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154), [#155](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/155), [#156](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/156), [#157](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/157), [#158](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/158), [#159](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/159) | [#160](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/160) Sales soft delete/restore and [#161](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/161) audit viewer remain open. | [#271](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/271), [#277](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/277), [#281](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/281), [#284](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/284), [#292](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/292), [#298](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/298) |
| UI/UX Designer | [#168](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/168), [#169](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/169), [#170](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/170), [#171](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/171), [#172](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/172) | None in the planned Sprint 4 UI/UX issues. | [#231](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/231), [#232](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/232), [#233](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/233), [#236](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/236), [#241](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/241) |
| Tester | [#179](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/179), [#180](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/180), [#181](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/181), [#182](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/182), [#183](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/183), [#184](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/184) | The final report withholds sign-off; its results are not a current-main retest. | [#262](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/262), [#263](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/263), [#272](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/272), [#273](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/273), [#274](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/274), [#275](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/275) |
| Scrum Master | [#190](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/190), [#191](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/191), [#192](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/192), [#193](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/193) | [#194](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/194) remains open pending this report and ratified action items. | [#250](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/250), [#251](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/251), [#252](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/252), [#276](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/276), [#279](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/279), [#280](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/280) |

This is a repository-state summary, not a claim that every closed issue
passed integrated acceptance testing. The Sprint 4 planning, mid-sprint, and
release-readiness records provide additional scope, sequencing, and risk
details.

## Tester outcomes and evidence limits

The final Tester report is dated December 9, 2026. Its test tree was based on
an earlier revision; the report itself notes that `main` has since advanced.
The current `main` is `8a6de9d`, so none of the results below establish a
pass or fail for that current revision.

| Check recorded by the Tester | Recorded result | Interpretation |
| --- | --- | --- |
| Latest-main `web/`: `npm.cmd run lint` | **PASS** | Pass on the report's earlier tested snapshot only. |
| `node --test lib/authorization-routes.test.mjs lib/dashboard-policy.test.mjs` | **FAIL** — 156 passed, 2 failed | Two test-maintenance failures; not confirmed product defects. |
| Selected `lib/*.test.mjs` suite, excluding `root-startup.integration.test.mjs` | **FAIL** — 486 passed, 2 failed, 488 total | Not a complete suite pass; the startup integration test was excluded. |
| Stale local `web/`: `npm.cmd test` | **PASS** — 494 tests | Secondary evidence from an older, dirty branch; not current-main evidence. |
| Latest-main build | **NOT VERIFIED** | The isolated export's external `node_modules` junction was rejected by Next/Turbopack. |
| `npm.cmd run test:e2e` | **BLOCKED** | Port 4173 was occupied; authenticated credentials/configuration were unavailable. |
| Database verification scripts | **NOT RUN** | No configured test database and no `psql` executable were available. |

The two failures recorded in the report were:

1. `authorization-routes.test.mjs`: the dashboard module-page test did not mock
   `@/components/sales-list` (`MODULE_NOT_FOUND`).
2. `dashboard-policy.test.mjs`: a Job History test expected implicit rights
   for Admins, while the current policy grants those implicit rights to
   Superadmins and requires explicit grants for Admins and Users.

The Tester describes these as test-maintenance failures, not confirmed
user-facing defects. The report also says live browser workflows, database
verification, RLS/direct-request checks, and integrated cross-module testing
were not established. Re-run the relevant checks against a supported
non-Production environment and the intended release candidate before making
any current release-readiness claim.

## Retrospective record

| Item | Record |
| --- | --- |
| Meeting held | Confirmed by the Scrum Master. |
| Meeting date and attendees | Not provided; no date or attendee list is recorded here. |
| Discussion | The team discussed assigned tasks and how to complete them. No more detailed notes were provided. |
| Review/demo outcome | Not recorded. This report does not claim that a demo occurred. |
| Individual peer evaluations | Excluded. No approved anonymized summary was provided. |

### Repository evidence to inform the discussion

These are observable repository facts, not quotes or attributed opinions from
team members:

- Work was delivered across DBA, Developer, UI/UX, and Tester workstreams, as
  shown by the merged PRs linked above.
- The database work PRs #225, #226, and #228 have recorded migration
  verification results in the planning record.
- The Tester documented failed, blocked, and untested work instead of
  presenting the sprint as fully signed off.
- Issues #160 and #161 remain open, and the final tester evidence predates the
  current `main` revision.

### Improvement topics from the project records

The Sprint 4 records point to the following topics for team discussion; the
repository does not establish that the team adopted them as retrospective
feedback:

- Keep QA evidence tied to the exact code revision and environment being
  reviewed; issue closure alone is not test sign-off.
- Complete and verify the remaining Sales soft-delete/restore and audit-viewer
  work tracked by #160 and #161.
- Re-run automated and integrated checks against the current candidate,
  including the previously blocked browser and database checks where an
  approved non-Production environment is available.
- Record decisions, action owners, and calendar follow-up dates when they are
  agreed, rather than leaving proposed items indistinguishable from commitments.

## Follow-up actions

No agreed action items, named owners, or follow-up dates were supplied or
recorded. The table below contains **proposals only**; none is represented as
team-approved. Confirm, revise, or remove each item with the team before this
report is finalized.

| Proposed follow-up | Suggested owner | Follow-up date | Agreement/status |
| --- | --- | --- | --- |
| Re-run the required automated checks against the current release candidate and update the QA report with its exact revision. | Tester and Developer; named owner TBD | TBD | Proposed; not ratified. |
| Complete #160 and #161, then record implementation and verification evidence. | Existing issue assignees; confirm at team follow-up | TBD | Proposed; not ratified. |
| Confirm the approved non-Production environment and schedule the blocked database, browser, permission, and end-to-end checks. | Project Owner, DBA, and Tester; named owner TBD | TBD | Proposed; not ratified. |
| Ratify this retrospective's action list with owners and calendar dates and update the project board. | Scrum Master and team | TBD | Required before #194 can be considered complete; not yet agreed. |

## Residual risks and carryovers

- **QA sign-off:** The final Tester recommendation is **BLOCKED / NOT SIGNED
  OFF**. Do not describe Sprint 4 as fully regression-tested or approved for
  release on the basis of this report.
- **Stale test evidence:** The recorded automated results predate current
  `main` at `8a6de9d`; a current-candidate rerun is outstanding.
- **Open implementation issues:** Sales soft delete/restore #160 and the
  Superadmin audit viewer #161 remain open in GitHub.
- **Unverified runtime/security behavior:** The final Tester report does not
  establish live RLS, direct-request authorization, browser workflows, or
  database-backed verification in an integrated non-Production environment.
- **Retrospective completion:** Team-agreed action owners and follow-up dates
  remain unknown. Proposed actions must not be recorded as commitments until
  the team confirms them.
- **Peer-evaluation privacy:** No individual evaluations or identifiable
  feedback are included. Add an anonymized summary only if the team explicitly
  approves it.

## Completion status

This document records the available project and test evidence and the limited
retrospective information provided. It is **not final** until the team
confirms the agreed actions, owners, and follow-up dates. Keep #194 open and
this PR in Draft until that confirmation is recorded; peer review and merge
into `main` are still required by the issue's Definition of Done.
