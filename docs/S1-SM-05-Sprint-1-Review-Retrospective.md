# Sprint 1 Review and Retrospective Report

## Meeting record

| Item | Record |
| --- | --- |
| Sprint | Sprint 1 |
| Meeting date | Not provided |
| Attendees | John Elijah Pangilinan (DB Admin); Shan Michael De Leon (Developer); Shanelle Kyan M. Cuarte (Scrum Master); Joshua Morning Lazaro (Tester); Marl Gem Barozo (UI/UX Designer) |
| Review/demo | The team tested the website. The supplied notes do not specify the environment, screens or acceptance results. |

### What went well

The team attended the review and tested the website. No further specific wins were recalled in the notes supplied for this report.

### What did not go well

Attendees could not recall specific problems or concerns. This means the retrospective feedback was not captured; it does not mean that no problems occurred.

### Action items for Sprint 2

The Sprint 2 follow-up is tracked in [Issue #99](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/99), which is assigned to the Scrum Master and remains open. The issue does not record individual execution owners or due dates.

| Process improvement | Concrete next step | Tracking / status |
| --- | --- | --- |
| Improve PR naming and keep changes atomic. | Use the task/role naming convention and submit single-responsibility PRs. | Tracked in #99; follow-up remains open. |
| Prevent integration conflicts. | Coordinate migration ownership and numbering before implementation, then validate migrations before merge. | Tracked as conflict prevention in #99. Sprint 2 migration conflicts were later addressed in [PR #197](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/197), so this remains an area to monitor. |
| Make dependencies and handoffs earlier. | Agree on database/schema readiness and hand off requirements from DBA to Developer before dependent feature work begins. | Tracked in #99; early DBA-to-Developer handoffs are an acceptance criterion there. |

These are the action areas recorded in the Sprint 2 backlog. The meeting notes supplied do not establish that the group explicitly ranked or assigned them during the retrospective.

## Sprint 1 completion snapshot

At the time of this report, the Sprint 1 issues numbered #13 through #42 had 29 of 29 non-report tasks closed. Issue #31, this review and retrospective report, remained open.

### Merged PR completion tallies

The count uses the basis in [MID_SPRINT_CHECK.md](../.github/docs/MID_SPRINT_CHECK.md): merged, role-related PRs authored by the listed member. Unmerged PRs, unrelated work, and PRs for another sprint are excluded. Target minimums come from [TEAM_AGREEMENTS.md](../.github/docs/TEAM_AGREEMENTS.md). PR numbers are included to make the count auditable.

| Role | Member | Counted merged PRs | Count | Target | Progress |
| --- | --- | --- | ---: | ---: | ---: |
| Scrum Master | Shanelle Kyan M. Cuarte | #43, #44, #65, #66 | 4 | 5 | 80% |
| DB Admin | John Elijah Pangilinan | #51, #55, #60, #69, #70, #79 | 6 | 6 | 100% |
| Developer | Shan Michael De Leon | #52, #63, #73, #76, #78, #81, #83, #132, #133, #196 | 10 | 8 | 125% |
| Tester | Joshua Morning Lazaro | #47, #80, #116, #117, #118, #119 | 6 | 6 | 100% |
| UI/UX Designer | Marl Gem Barozo | #49, #56, #57, #58, #59, #64, #68, #72, #75, #77, #82 | 11 | 5 | 220% |

The Scrum Master tally is a pre-merge snapshot and does not include this report PR. If this report PR is merged and counted as a role-related delivery, the Scrum Master tally becomes 5/5 (100%).

## Evidence limits

The meeting date, specific demo acceptance results, and detailed answers to “What went well” and “What did not go well” were not supplied. This report records those gaps instead of inferring meeting feedback or claiming unverified test results. Update it if the team recovers additional notes.
