# Sprint 2 Progress Check and Impediment Log

## Audit basis

**Reviewed:** December 9, 2026

**Source:** The owner-level [Sprint 2 Project Board view](https://github.com/users/SKCuarte/projects/1/views/5), filtered to the Sprint 2 milestone, plus the linked issue records and existing QA report.

The board contains 31 assigned issues: 23 Done, 3 In Progress, 0 In Review, and 5 Todo. Its priority counts are 1 P0, 3 P1, 4 P2, and 23 P3. The Sprint 2 milestone was due November 24, 2026, so this is a dated progress audit after the milestone deadline; it is not evidence that a mid-sprint meeting occurred on this date.

## Progress by role

| Role | Completed | In progress | Todo / remaining |
| --- | --- | --- | --- |
| DB Admin | Six planned issues, [#84-#89](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/84), are Done. | None. | [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) is Todo and marked P0 - Blocker; assigned to John Elijah Pangilinan. |
| Developer | [#90-#97](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/90), eight issues, are Done. | None. | None. |
| UI/UX Designer | [#110-#114](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/110), five issues, are Done. | None. | None. |
| Tester | [#103-#104](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/103), [#106](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/106), and [#108](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/108) are Done. | [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) is In Progress; live database and browser verification remain in its acceptance criteria. | [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) is Todo and assigned to Joshua Morning Lazaro. |
| Scrum Master | None yet. | [#98](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/98) and [#99](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/99) have open PRs [#238](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/238) and [#239](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/239), respectively. | [#100](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/100), [#101](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/101), and [#102](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/102) are Todo. |

These are Project Board workflow states, not GitHub issue open/closed states. The two Scrum Master issues with open PRs (#98 and #99) are represented in the board's In Progress column; no issues are currently in the In Review column.

## Impediment log

| ID | Impediment and impact | Owner(s) | Status | Mitigation and exit evidence |
| --- | --- | --- | --- | --- |
| IMP-S2-01 | Main Supabase schema, the professor's HopeDB SQL and Student Guide, and repository migrations may not agree. Dependent Sprint 2 database and application work must not proceed against an unconfirmed schema. Tracked in [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200). | John Elijah Pangilinan (DB Admin; assigned owner). Developer and Scrum Master participate in handoff and tracking. | Open; P0 - Blocker; Todo on the board. The issue lists detailed deliverables but does not yet link their completion evidence. | Compare the schemas and document the field/table differences; confirm the canonical schema and mappings with the team; prepare a forward-only migration or approved mapping that preserves data and Auth relationships; validate row counts, foreign keys, constraints, audit fields, and access policies in DEV; do not modify Main. Keep dependent work blocked until the team decision and successful DEV validation are recorded on #200. |

The Sprint 2 board has no separate Blocked column; #200 is in Todo despite its blocker title and P0 priority. It is the only card explicitly labeled BLOCKER/P0 in the view. Other Todo work is unstarted, not assumed to be blocked.

The Scrum Master confirmed on December 9 that the DBA-to-Developer handoff and DEV validation referenced by [#99](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/99) are complete; the confirmation is recorded in [PR #239](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/239). This does not establish that #200's full schema comparison, canonical decision, migration/mapping, and detailed data/access validation are complete, so #200 remains open.

## QA and release risks

- The existing [Sprint 2 bug triage report](../../testing/S2/S2-TST-06-Sprint-2-Bug-Triage.md) records no confirmed product defect in its reviewed tests, but explicitly is not Sprint 2 sign-off. Its automated and CI results are tied to the baseline recorded in that report; mocked tests and CI do not prove live database behavior.
- [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) remains in progress for live trigger, audit, child-row-retention, and browser verification on an isolated development/test database. Do not use production data.
- [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) remains open for reproducible bug reports and retesting. No bug should be filed without a reproducible failure, and an absence of reports is not release sign-off.
- Keep the unresolved schema and live-verification work visible as carryover; do not report the Sprint 2 milestone as complete based only on the 23 Done cards.
