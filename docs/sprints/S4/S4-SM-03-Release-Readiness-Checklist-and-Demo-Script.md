# Sprint 4 Release Readiness Checklist and Demo Script

**Status snapshot:** December 9, 2026 (GitHub issue, PR, and Actions records checked through 13:55 UTC)

**Code snapshot:** `main` at `0993ee4087426244150a99f8c9859f303282fcab`

**Trackers:** [Hope ERP Project Board](https://github.com/users/SKCuarte/projects/1) · [Sprint 4 milestone](https://github.com/SKCuarte/2BSIT-2_AltF4Project/milestone/4)

> **Current recommendation: NO-GO.** This is a readiness record for the authorized decision-maker, not release approval or authorization to deploy, alter a hosted database, or run migrations. No approved demo/release environment is recorded. Sales header and line-item work is now in `main`, but payment and report UI work remains open. The checked-in final tester report still withholds QA sign-off and predates this code snapshot.

## Release-readiness checklist

At the actual release checkpoint, record an evidence link, reviewer, and date for every item. Re-check live issue, PR, and Actions status; this snapshot is not a substitute for current evidence.

| Gate | Snapshot evidence | Status / required action |
| --- | --- | --- |
| Approved demo/release environment | No approved interactive demo environment or release target is recorded in the repository or issue metadata. GitHub's `smoke-test` environment is for CI; it is not automatically the approved demo environment. | **BLOCKED.** The authorized owner must identify and approve an isolated non-production environment, its non-secret URL/project reference, and its data/account owner. Do not record credentials or secret values here. |
| Sprint 4 scope completion | Developer issues #154 and #155 are closed; PRs [#271](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/271) and [#277](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/277) are merged. Developer issues #156-#161 remain open. DBA issues #140-#145, UI/UX issues #168-#172, and Tester issues #179-#184 are closed in GitHub. | **BLOCKED.** Payment and balance UI (#156, #159), reports (#157, #158), Sales soft delete/restore (#160), and the audit viewer (#161) remain outstanding. Review the [live Sprint 4 milestone](https://github.com/SKCuarte/2BSIT-2_AltF4Project/milestone/4) before release. Closed issue status alone does not establish that work passed testing. |
| Database work and DBA review | Sales totals, payment balances, and report-query PRs [#225](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/225), [#226](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/226), and [#228](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/228) are merged; DBA task issues #140-#145 are closed. Main's [HOPE migrations run #48317313518](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48317313518) passed on this snapshot. | **CI PASS; TARGET APPROVAL NOT RECORDED.** CI uses a disposable database. Obtain and record separate DBA review of the actual approved non-production target, schema, migration plan, and backup/restore plan before any database action. This checklist does not authorize applying migrations. |
| User-facing implementation | Sales list/header and line-item changes are merged through PRs #271 and #277. Payment and report user interfaces remain tracked by open issues #156-#159; #160-#161 also remain open. | **PARTIAL.** Database query checks do not prove the user-facing workflow. Complete the remaining issues and verify every demo flow end to end. |
| UI/UX readiness | UI/UX issues #168-#172 are closed. | **TRACKER CLOSED; VERIFY THE RELEASE CANDIDATE.** Confirm the implemented screens match the approved handoff and that final changes are present in the candidate. |
| Tester results and sign-off | Tester issues #179-#184 are closed, but the checked-in [S4-TST-06 final report](../../testing/S4/S4-TST-06-Final-Test-Sign-Off-Report.md) states **BLOCKED - QA sign-off is not granted**. It tests an earlier revision (`22469d5...`, with `main` at `a00a0bb...`), not this snapshot. | **BLOCKED.** Ask the Tester to re-run and document the full regression against the current release candidate and approved non-production environment. The report's earlier two test failures must be re-evaluated on the candidate; neither issue closure nor this checklist counts as sign-off. |
| Web smoke / authentication | [Web smoke run #48317313498](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48317313498) passed on `0993ee4087426244150a99f8c9859f303282fcab`. | **PASS FOR THIS CI RUN ONLY.** CI smoke is not the Sprint 4 business-flow regression and does not approve the demo environment. Re-run on the final candidate and attach separate S4 E2E evidence. |
| Registration notification delivery | The latest [Registration notification outbox run #48256686144](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48256686144) failed on older commit `fefbb4c...`; no later run for this workflow is recorded on the current snapshot. | **NEEDS RE-RUN / DISPOSITION.** Determine whether the failure reproduces on the candidate and verify approval notification delivery using the approved test mail path. Do not expose or copy setup links or tokens into evidence. |
| Dependency security review | `npm ci` in the current Web smoke run reported 8 audit findings (7 moderate, 1 critical). | **BLOCKED / NEEDS TRIAGE.** Review the current lockfile findings, record affected packages and exploitability, and document remediation or an authorized accepted-risk decision. Do not run automatic dependency updates as release preparation without review. |
| Server-role least privilege | Issue [#129](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/129) is closed. | **TRACKER CLOSED.** Confirm the DBA's required least-privilege review for the actual release target; never expose the service-role key to clients. |
| User Management / legacy schema follow-ups | Issues [#195](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/195) and [#200](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/200) are closed. The final tester report still describes live User Management and database-backed behavior as unverified. | **REVALIDATE IF IN RELEASE SCOPE.** Treat issue closure as tracker state, not runtime evidence; include the required checks in the tester's candidate-specific report. |
| Open defects and risks | The current open-issue query found no issues labeled `bug`; open Sprint 4 implementation issues and the risks above remain. | **NOT CERTIFIED.** No bug label is not evidence of zero defects. The Tester must review current issues and document the disposition of every known failure, risk, and untested requirement. |
| Release decision | No authorized release decision is recorded here. | **NO-GO recommendation for review.** Reassess after blocking gates have evidence. The authorized decision-maker must record Go/No-Go, name/role, and date. |

### Required approvals before release

- [ ] Product/project owner approves scope and acceptance results and records the final release decision.
- [ ] DBA records review of the approved target schema, migrations, and backup/restore plan. Issue #145 being closed is not target-specific approval.
- [ ] Tester records final E2E, regression, permission, and defect results against the release-candidate commit in the approved environment.
- [ ] Security/configuration owner approves the isolated non-production demo environment and test-account/mail setup, and records the dependency-risk disposition.
- [ ] All required PRs are merged and required checks pass on the final candidate, not merely an earlier branch or commit.
- [ ] The authorized decision-maker records the Go/No-Go decision. A Go decision does not itself authorize a database migration; follow the separate approved deployment/change process.

## Demo script

**Execution status: NOT RUN.** The demo environment is not approved or recorded, and payments and reports are not complete. Sales header and line-item implementation is in `main`, but it has not been validated as part of the end-to-end demo. This is a planned walkthrough; do not present blocked steps as implemented or tested.

### Preflight - stop unless approved

1. Record the approved environment name, non-secret URL/project reference, app commit, database migration status, demo operator, and approval date in the release record. Do not substitute the CI `smoke-test` environment without explicit approval.
2. Confirm the target is isolated DEV/test, never Production. Obtain the DBA's separate written authorization for any required migration or fixture preparation; do not run migration, reset, backup, or restore commands as part of this script.
3. Prepare synthetic applicant, customer, product, employee, sale, and payment records. Have the DBA approve the specific data source and setup process before use.
4. Provision disposable Superadmin/approver and standard-User accounts through the authorized process. Keep credentials in the approved secret manager; do not put them in this document, chat, logs, screenshots, browser recordings, or the demo deck.
5. Confirm the approved test email path for the one-time approval setup link. Supabase Auth email and application approval notification delivery are separate; the latest outbox workflow failure has not been re-run on this snapshot. If delivery is unavailable, stop and record the blocker rather than copying a token into the demo.
6. Record the release-candidate commit. Re-run required CI, authenticated smoke, and S4 E2E checks for that commit/environment; the current main CI runs are evidence for `0993ee...` only.

### Walkthrough - run only after preflight passes

| Step | Presenter action | Expected result / evidence | Availability at snapshot |
| --- | --- | --- | --- |
| 1. Submit registration | In a clean browser session, open `/register` and submit a synthetic applicant account. | Registration returns the neutral pending state; the pending account is visible to an authorized approver. Do not use a real person's address. | Registration exists; verify the approved environment and candidate-specific result first. |
| 2. Approve applicant | Sign in as a Superadmin approver, open `/dashboard/users`, and approve the pending test account. | The account is approved and the notification event is delivered through the approved test path. Show the result, not a raw setup link/token. | User Management exists; revalidate live behavior and delivery. The earlier outbox workflow failed and has not been re-run on this snapshot. |
| 3. Complete setup and sign in | Use the one-time link from the isolated test mailbox, set the applicant's password, then sign in at `/login` in a fresh session. | The approved account signs in and Dashboard loads after reload. | Main smoke run #48317313498 passed on this snapshot; this is not a substitute for the complete demo flow. |
| 4. Assign and verify rights | As Superadmin, assign only the approved scenario rights to the test User. Sign in as that User and exercise one allowed action and one denied action. | Allowed controls/routes work; ungranted actions are denied server-side. Record exact right codes and sanitized outcomes. | Rights management exists; end-to-end rights verification is not established by the smoke result. |
| 5. Create a sale and line items | Create a sale with a synthetic customer and salesperson; add products and quantities. Include a product with a price-history change and select sale dates on each side of its effective-date boundary. | The unit price is resolved as of the sale date; line amounts and total match the approved database rules. Record any invalid or unresolved price behavior. | **IMPLEMENTED IN MAIN** through merged PRs #271/#277. Database CI verifies selected SQL cases; full UI/E2E acceptance remains unverified. |
| 6. Record payment and review balance | After payment and balance work is complete, record a partial payment and then another payment or full payment using approved synthetic data. | Active linked payments reduce the balance according to approved rules; unpaid/partial/paid/overpaid results and sale statuses are correct. | **BLOCKED:** payment entry and balance UI issues #156 and #159 remain open. |
| 7. Run reports | After report work is complete, run Product Master List, Active Employees, All Employees, Employee Job History, Top Customers, Top Products, and Top Sales for approved date ranges. Show one role with a report right and one without it; demonstrate Top N and print/PDF only if implemented. | Report rights are enforced server-side; date bounds, totals, tie-breaking, and sensitive-field visibility match approved requirements. | **BLOCKED:** report UI issues #157-#158 remain open. Merged database report queries do not complete the UI workflow. |
| 8. Close the demo | Sign out of each account. Record the commit, environment, test account roles (not credentials), results, defects, and cleanup owner. | Evidence is sanitized; synthetic data is cleaned up only by the approved process and only in the approved non-production environment. | Pending authorized demo run and tester sign-off. |

### Demo outcome record (complete during the approved run)

- Environment name / non-secret project reference: **TBD - no environment approved yet**
- Approval owner and date: **TBD**
- App commit / migration status: **TBD**
- Test roles used (no names, emails, or passwords): **TBD**
- Steps passed / failed / blocked and evidence links: **TBD**
- Open defects and cleanup owner: **TBD**
- Tester recommendation: **TBD**
- Authorized release decision, decision-maker, and date: **TBD**

Merging this documentation update may close issue #192, which tracks creation of the checklist and script. It does not change the **NO-GO** release recommendation or close any implementation, test, security, or approval gate.
