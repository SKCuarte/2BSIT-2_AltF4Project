# S3-SM-02: Sprint 2 Carryover Decisions

## Team decision

The team approved moving issues [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105), [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109), and [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) from Sprint 2 into Sprint 3. Their existing owners, priorities, and work status were retained. No duplicate issues were created.

This decision supplements the Sprint 3 planning record in [PR #245](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/245).

## Carryover review

| Issue | Sprint 3 priority and status | Owner retained | Reason, dependency, and remaining work |
| --- | --- | --- | --- |
| [#105](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/105) — Customer/Product soft delete and restore verification | P1; In Progress | `morninglazaro644-art` | Mocked tests exist, but live trigger, audit, child-row-retention, and browser behavior remain unverified. Complete those checks only with synthetic data in an isolated DEV/test database. The work depends on a suitable, stable DEV schema; coordinate with #200 before relying on live results. |
| [#109](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/109) — Sprint 2 bug reports and fix verification | P1; Todo | `morninglazaro644-art` | The current triage records no confirmed defects, but Sprint 2 QA sign-off is not complete. Run the remaining Sprint 2 verification, file only reproducible defects, and retest any fixes. Keep this scoped to Sprint 2; do not duplicate Sprint 3 testing issue #178. |
| [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) — Supabase schema reconciliation blocker | P0; Todo | `johnelijah0322-dev` | The canonical schema comparison and successful Dev validation remain outstanding. Document the team's canonical-schema decision, prepare a forward-only migration or approved mapping plan, and validate it in the Dev project. Do not modify Main directly. This blocks confidence in Sprint 2 work that depends on the affected schema. |

Priorities remain P0 for #200 and P1 for #105 and #109. Existing assignees and statuses were not changed during the carryover decision.

## Items remaining in Sprint 2

Issues #98–#102 remain in the Sprint 2 milestone while their existing pull requests are reviewed. They were not selected for carryover; do not duplicate or re-plan work already under review.

## Board update

After team approval, the three selected issues were moved to the Sprint 3 milestone on the existing Hope ERP - Sprint Board. The Sprint 3 view filtered by `milestone:"Sprint 3"` showed all three issue cards and no duplicate cards. Before this PR was created, the board showed 43 matching items: 12 Todo, 4 In Progress, 1 In Review, and 26 Done.

After creating [PR #246](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/246), issue #186 was moved to In Review on the existing board and its Development section linked to the PR. The board then showed 43 matching items: 12 Todo, 3 In Progress, 2 In Review, and 26 Done. These counts are snapshots, not a new board or a scope change.

## Guardrails

- Keep all live database and browser verification on an isolated DEV/test environment with synthetic data; never use production data.
- Keep #105 open until its live database/browser evidence is recorded.
- Do not treat #109's absence of confirmed bugs as Sprint 2 QA sign-off.
- Do not treat #200's carryover as approval to change Main; wait for team agreement and successful Dev validation.
- This record does not close or replace any carryover issue. Each issue remains subject to its own acceptance criteria and peer review.
