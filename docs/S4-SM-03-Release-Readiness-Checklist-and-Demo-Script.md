# Sprint 4 Release Readiness Checklist and Demo Script

**Status snapshot:** December 9, 2026 (GitHub issue, PR, and Actions records)

**Code snapshot:** `main` at `910cf3fa4feecb0494789f77a0b6004318dfb8f9`

**Trackers:** [Hope ERP Project Board](https://github.com/users/SKCuarte/projects/1) · [Sprint 4 milestone](https://github.com/SKCuarte/2BSIT-2_AltF4Project/milestone/4)

> **Current recommendation: NO-GO.** This is a readiness record for the authorized decision-maker, not release approval or authorization to deploy, alter a hosted database, or run migrations. The demo environment has not been approved or recorded. The S4 Sales, Payment, and Reports user workflows are not implemented in the current app, and final tester and DBA sign-offs remain open.

## Release-readiness checklist

Use this table again at the actual release checkpoint. Record an evidence link, reviewer, and date for every item; do not mark a gate passed based only on this snapshot.

| Gate | Snapshot evidence | Status / required action |
| --- | --- | --- |
| Approved demo/release environment | No approved interactive demo environment or release target is recorded in the repository or issue metadata. The GitHub `smoke-test` environment is for CI; it is not automatically the approved demo environment. | **BLOCKED.** The authorized owner must identify and approve an isolated non-production environment, its non-secret URL/project reference, and its data/account owner. Do not add credentials or secret values here. |
| Sprint 4 scope completion | The milestone has 30 planned task issues: 7 closed and 23 open. DBA #140–#142 and UI/UX #168–#171 are closed. | **BLOCKED.** Open tasks include DBA #143–#145, Developer #154–#161, UI/UX #172, Tester #179–#184, and Scrum Master #190–#194. Review the [live milestone](https://github.com/SKCuarte/2BSIT-2_AltF4Project/milestone/4) before release. |
| Required database PRs | Merged: sales line totals [PR #225](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/225), payment balances [PR #226](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/226), report queries [PR #228](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/228). | **PARTIAL.** DBA audit query #143, sales delete verification #144, and final DB review/rebuild/backup #145 remain open. Obtain documented DBA review before any release database action. |
| Developer PRs and workflows | Sales, line items, payment entry/balance UI, reports UI, soft delete/restore, and audit viewer are tracked by [#154–#161](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154). | **BLOCKED.** All eight Developer issues remain open. Current `web/app/dashboard/[module]/page.tsx` renders Sales and Reports as placeholders; database report functions do not mean the user-facing workflows are complete. |
| UI/UX readiness | UI issues #168–#171 are closed; final consistency/usability issue [#172](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/172) remains open, with [PR #241](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/241) open. | **PENDING.** Obtain the final review and confirm the implemented screens match the approved handoff before demo. |
| Tester results and sign-off | All Sprint 4 tester issues [#179–#184](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/179) remain open, including E2E [#182](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/182), regression #183, and final sign-off #184. | **BLOCKED.** Record tested commit, approved environment, results, open defects, and tester sign-off. Do not infer success from DBA SQL verification. |
| Web smoke / authentication | Latest recorded main Web smoke run [#48167724400](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48167724400) failed on commit `88fcac5`. Three tests passed and one approved standard-User flow failed: sign-in did not reach `/dashboard`; the run also logged PostgREST `PGRST205` during module lookup. Root cause was not established. No later smoke run on the current `main` snapshot was found. | **BLOCKED.** Diagnose and rerun the authenticated smoke suite against the approved isolated environment and the release candidate commit. The CI smoke suite is not the S4 business-flow E2E suite. |
| Dependency security review | The same Web smoke run's `npm ci` output reported 8 audit findings (7 moderate, 1 critical); no triage or disposition is recorded in this checklist. | **BLOCKED / NEEDS TRIAGE.** Review the current lockfile findings, record affected packages, exploitability, and remediation or accepted-risk decision. Do not run automatic dependency updates as part of release preparation without review. |
| Server-role least privilege | Open [issue #129](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/129) tracks review of broad `service_role` privileges from migration 009 and requires a consumer/privilege matrix with DBA review. | **NEEDS DBA/SECURITY DISPOSITION.** Inventory the current server-side consumers and record the required privilege decision before release approval; never expose the service-role key to clients. |
| Database CI | [HOPE migrations / verify run #48186914153](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48186914153) passed on current main after PR #228. | **PASS FOR THAT CI RUN ONLY.** CI uses a disposable PostgreSQL service; this does not verify the live/approved DEV schema or authorize applying migrations. Complete #145 and record target-specific DBA approval separately. |
| User Management E2E follow-up | [Issue #195](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/195) remains open for User Management UI/API/database checks, including last-Superadmin protections. | **PENDING.** Confirm whether this is a release gate; do not silently treat an open verification follow-up as passed. |
| Schema reconciliation / legacy blocker | Open [issue #200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) is titled a P0 Main Supabase schema blocker. Its label/body identify Sprint 2 while GitHub currently places it in the Sprint 3 milestone. | **BLOCKED / NEEDS OWNER DISPOSITION.** DBA and authorized project owner must confirm whether it remains active, resolve its sprint classification, and record a verified non-production schema/reconciliation decision before any release database action. |
| Open defects | The open-issue query returned no issues with the `bug` label at this snapshot; open QA and schema issues above remain. | **NOT CERTIFIED.** No bug label is not evidence of zero defects. Tester must review current issues and provide the final defect disposition in #184. |
| Email and account setup | Registration approval uses Supabase Auth and a separate application SMTP/outbox flow; the repository documents both configuration and delivery limitations in [`web/README.md`](../web/README.md). | **PENDING.** Verify only in the approved test environment with disposable accounts and test mailboxes. Never record setup links, passwords, tokens, service-role keys, or SMTP secrets. |
| Release decision | No authorized release decision is recorded here. | **NO-GO recommendation for review.** Reassess after all blocking gates above have evidence and the authorized decision-maker records Go/No-Go, name/role, and date. |

### Required approvals before release

- [ ] Product/project owner approves scope, acceptance results, and the final release decision.
- [ ] DBA records review of the target schema, migrations, backup/restore plan, and any required DEV rehearsal under issue #145. This checklist is not that approval.
- [ ] Tester records final E2E, regression, permission, and defect results under #182–#184.
- [ ] Security/configuration owner confirms the approved non-production demo environment and test-account/mail setup.
- [ ] All required PRs are merged to `main`; checks pass on the final release candidate, not merely on an earlier branch or commit.
- [ ] The authorized decision-maker records the Go/No-Go decision. A Go decision does not itself authorize a database migration; follow the separate approved deployment/change process.

## Demo script

**Execution status: NOT RUN.** The environment is unapproved, and Sales, Payments, and Reports are placeholders in the current app. The following is a planned walkthrough; do not present blocked steps as implemented or tested. Start only after the release gates above are cleared and the relevant S4 implementation issues and #182 are complete.

### Preflight — stop unless approved

1. Record the approved environment name, non-secret URL/project reference, app commit, database migration status, demo operator, and approval date in the release record. At this snapshot, no environment is approved; do not substitute the CI `smoke-test` environment without explicit approval.
2. Confirm the target is isolated DEV/test, never Production. Obtain the DBA’s separate written authorization for any required migration or fixture preparation; do not run migration/reset/restore commands as part of this script.
3. Prepare synthetic applicant, customer, product, employee, sale, and payment records. `db/seeds` contains fictional Customer/Product/Price History and HR examples, but no dedicated Sprint 4 Sales/Payment seed. Have the DBA approve the specific synthetic Sales/Payment data source before use.
4. Provision disposable Superadmin/approver and standard-User accounts through the authorized process. Keep credentials in the approved secret manager; do not put them in this document, chat, logs, screenshots, browser recordings, or the demo deck.
5. Confirm the approved test email path for the one-time approval setup link. Supabase Auth email and application approval SMTP are separate; if delivery is unavailable, stop and record the blocker rather than copying a token into the demo.
6. Record the release-candidate commit and ensure current database CI, authenticated smoke, and S4 E2E evidence are green for that commit/environment.

### Walkthrough — run only after preflight passes

| Step | Presenter action | Expected result / evidence | Availability at snapshot |
| --- | --- | --- | --- |
| 1. Submit registration | In a clean browser session, open `/register` and submit a synthetic applicant account. | Registration returns the neutral pending state; the pending account is visible to an authorized approver. Do not use a real person’s address. | Authentication/registration exists; verify the approved environment and current test result first. |
| 2. Approve applicant | Sign in as a Superadmin approver, open `/dashboard/users`, and approve the pending test account. | Approval creates the configured notification event; no privileged data is exposed to the applicant before approval. Show the result, not the raw setup link/token. | User Management exists; revalidate after the open #195 checks. |
| 3. Complete setup and sign in | Use the one-time link from the isolated test mailbox, set the applicant’s password, then sign in at `/login` in a fresh session. | The user becomes eligible only after approval/setup; Dashboard loads and remains available after reload. | Authentication smoke must pass on the candidate commit; latest recorded main smoke was failing. |
| 4. Assign and verify rights | As Superadmin, assign only the approved scenario rights to the test User. Sign in as that User and exercise one allowed action and one denied action. | Allowed controls/routes work; ungranted actions are hidden or denied server-side. Record exact right codes and sanitized outcomes. | Rights management exists; end-to-end rights verification is still pending in #182/#195. |
| 5. Create a sale and line items | After #154–#155 are implemented and tested, create a sale with a synthetic customer and salesperson; add products and quantities. Include a product with a price-history change and select a sale date on each side of the effective-date boundary. | The unit price is resolved as of the sale date; line amounts and total match the database rules; invalid/unresolved price behavior is visible and does not silently become zero. | **BLOCKED:** Sales and line-item UI issues #154–#155 are open; current Sales module is a placeholder. |
| 6. Record payment and review balance | After #156/#159 are implemented and tested, record a partial payment, then a second payment or full payment in the approved synthetic dataset. Show an inactive payment or overpayment only if the approved test data supports it. | Only Active linked payments reduce balance; unpaid/partial/paid/overpaid results match the approved rules; payment and sale statuses remain visible. | **BLOCKED:** Payment and balance UI issues #156/#159 are open; current Sales module is a placeholder. |
| 7. Run reports | After #157–#158 are implemented, run the approved employee and Top reports for a bounded date range. Show one role with the report right and one without it; demonstrate Top N and print/PDF only if implemented. | Report rights are enforced server-side; date bounds, totals, tie-breaking, and salary visibility match approved requirements. | **BLOCKED:** DBA report queries are merged, but Reports UI issues #157–#158 remain open and current Reports module is a placeholder. |
| 8. Close the demo | Sign out of each account. Record the commit, environment, test account roles (not credentials), results, defects, and cleanup owner. | Evidence is sanitized; synthetic data is cleaned up only by the approved process and only in the approved non-production environment. | Pending authorized demo run and tester sign-off. |

### Demo outcome record (complete during the approved run)

- Environment name / non-secret project reference: **TBD — no environment approved yet**
- Approval owner and date: **TBD**
- App commit / migration status: **TBD**
- Test roles used (no names, emails, or passwords): **TBD**
- Steps passed / failed / blocked and evidence links: **TBD**
- Open defects and cleanup owner: **TBD**
- Tester recommendation: **TBD**
- Authorized release decision, decision-maker, and date: **TBD**

Do not change the NO-GO recommendation or close release blockers until the owner/tester/DBA evidence is recorded and the authorized decision-maker reviews it.
