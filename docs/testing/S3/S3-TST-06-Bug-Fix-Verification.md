# S3-TST-06: Bug Reports and Fix Verification

## Scope and evidence

Reviewed available Sprint 3 test evidence and the related merged database fix
as of 2026-12-09. No production data or accounts were used.

## Fix verification

| Related work | Classification | Original reproduction / regression checks | Result and evidence |
| --- | --- | --- | --- |
| [Issue #135](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/135), fixed by [PR #219](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/219) | Sprint 3 database task, not classified as a defect report | Insert a second Active job-history row for the same employee and effective date but a different job; allow the same date for another employee; reuse an Inactive row's date for a different job without deleting history; continue rejecting a repeated employee/job/date primary key even when the existing row is Inactive. | **PASS.** The original cases are encoded in [`jobhistory_active_effective_date_verification.sql`](../../../db/verification/jobhistory_active_effective_date_verification.sql) and ran in the successful [HOPE migrations / verify workflow](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47933497502) on PR #219. PR #219 was peer-reviewed and merged. |

The database verification uses a transaction and rolls back its synthetic test
rows. The migration adds the partial unique index only after a preflight checks
for existing conflicting Active rows.

## Confirmed defects

No confirmed new product defects were found in the available regression
evidence. Therefore, no duplicate bug issues were filed. Issue #135 remains
classified as its original database task; its merged fix is recorded above as
related verification, not relabeled as a bug.

## Blockers and follow-up

| Item | Status | Follow-up owner |
| --- | --- | --- |
| Verify application and database behavior against the designated non-Production environment, using the tester's original account and data reproduction steps | **Blocked** — no configured non-Production Supabase/database credentials or disposable test accounts are available in this workspace. The [Sprint 1–2 regression report](https://github.com/SKCuarte/2BSIT-2_AltF4Project/blob/feature/S3-TST-05-regression-sprints-1-2/docs/S3-TST-05-Regression-Report.md) records the local configuration-dependent 503 and its limits. | Existing issue assignee, `morninglazaro644-art`, to coordinate access to the approved test environment and record results. |

The local unauthenticated User Management browser check returned 503 because
the app's administrator guard reports missing Supabase server configuration
before authentication can be checked. This is an environment limitation, not a
confirmed authorization defect. Authenticated browser tests were skipped
without test credentials.

No unresolved product defect has been confirmed from the evidence reviewed.
Re-open this assessment and file a linked bug issue if non-Production testing
reproduces a failure. Record the original steps, expected and actual results,
environment/build, severity, affected Sprint 3 task, evidence, and follow-up
owner on that defect issue; then verify the fix against the same steps.

## Outcome

Available CI evidence verifies the related database fix. Live Sprint 3
application and database verification remains blocked until the approved
non-Production environment is available. This record does not claim that
unexecuted live scenarios passed.
