# S4-TST-04: End-to-End Test Report

## Result summary

**Overall status: Partially verified; full end-to-end acceptance is blocked.**

Issue [#182](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/182)
requires one synthetic user to progress from registration and approval through
sales, payment, balances, and reports. The authentication/authorization layer
has automated unit/route-level coverage, but no complete non-Production
environment or implemented sales/payment/report path was available to execute
that journey.

Do not treat the passing route-level tests as proof of end-to-end behavior, and
do not close #182 until the blocked product workflows and a designated
non-Production run are completed.

## Environment and tested revision

| Item | Evidence |
| --- | --- |
| Local app/database configuration | `web/.env.local` and `db/.env` are absent. No credentials or disposable non-Production environment were supplied. |
| Current workspace branch | `feature/S3-TST-06-bug-fix-verification`; it contains unrelated pre-existing local changes. No files outside this report were changed for #182. |
| Browser test configuration | Playwright targets `http://127.0.0.1:4173`; authenticated smoke tests require `SMOKE_TEST_EMAIL` and `SMOKE_TEST_PASSWORD`. |
| Sales implementation | The sales header was added by [PR #271](https://github.com/SKCuarte/2BSIT-2_AltF4Project/pull/271), merged at 2026-12-09 03:29 UTC (11:29 UTC+8), after this report's test run. Its latest verify and smoke checks passed ([48220801205](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48220801205), [48220801141](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/48220801141)). Sale-line creation remains unimplemented (#155). |
| Remaining implementation dependencies | Sale details #155, payment entry #156, customer balances #159, reports part 1 #157, and reports part 2 #158 remain open. |

## Journey cases

| ID | Journey step and expected result | Result |
| --- | --- | --- |
| E2E-01 | Register a synthetic user as unverified and Pending. Email verification updates only the matching Pending account; it does not approve the account. | **Passed at unit/route level** in the registration and verification suites; **live E2E blocked** without email delivery and a disposable environment. |
| E2E-02 | Have a Superadmin approve the account as a separate action; complete the approved setup flow before login. | **Passed at unit/route level** for approval-token redemption and approval-route authorization. End-to-end email/setup link execution is **blocked**. |
| E2E-03 | Attempt protected access as unverified, Pending, Rejected, Inactive, and Blocked users. Each state must fail closed. | **Partially covered at unit/route level**: the executed tests cover Pending, Inactive, and Blocked access paths, invalid/pending approval tokens, and fail-closed authorization. A complete live matrix for all listed account states is **blocked**. |
| E2E-04 | Assign a limited set of approved rights; sign in; access a permitted feature; prove a feature with no matching right is denied in both UI and direct request. | **Passed at unit/route level** for per-right enforcement, approval/status gates, and immediate denial after revocation. A single-user browser/API journey is **blocked** without a test account. |
| E2E-05 | Create a sale with active customer, salesperson, and product. Resolve price as of sale date and derive line and transaction totals. | **Blocked**: sale-header creation is now in `main` via #271, but adding a product/quantity and calculating the transaction total still depends on open #155. Existing database price-view CI does not prove the full application flow. |
| E2E-06 | Record one or more approved payments and verify the transaction and customer balances, including partial and overpayment behavior. | **Blocked**: payment entry and its authorization rule are unresolved in #156; customer aggregation and access policy are unresolved in #159. The per-sale balance view has prior CI coverage, which is not application-level payment-flow evidence. |
| E2E-07 | Run each report allowed by the user’s assigned rights and attempt an unauthorized report. | **Blocked**: report UI/API implementations #157/#158 are open. Product Master List has no report function in the current report migration; salary visibility also requires the separate `JOBHISTORY_VIEW` rule. |
| E2E-08 | Record the non-Production build, synthetic fixtures, account/right assignments, and browser/API evidence. | **Blocked**: no designated test environment, credentials, or data source was supplied. |

## Automated checks executed

| Command (from `web/`) | Result |
| --- | --- |
| `node --test lib/manual-registration.test.mjs lib/manual-registration-route.test.mjs lib/email-registration.test.mjs lib/email-verification.test.mjs lib/registration-claim.test.mjs lib/admin-provisioning.test.mjs lib/rights-management.test.mjs lib/auth-policy.test.mjs lib/login-form.test.mjs lib/authorization-routes.test.mjs lib/dashboard-policy.test.mjs` | **PASS** — 262 tests, 0 failures. These are unit/route-level checks, not a full browser E2E journey. |
| `npm.cmd run test:e2e -- --grep "login page renders its sign-in controls"` | **Not run** — Playwright could not start because `http://127.0.0.1:4173` was already in use. No process was stopped or altered. |
| Authenticated Playwright smoke/permission specs | **Not run** — local `SMOKE_TEST_EMAIL` / `SMOKE_TEST_PASSWORD` and application environment configuration are absent. |

Prior database verification of sale-date prices and per-sale payment balances
is documented in
[S4-TST-01](./S4-TST-01-Sales-Price-As-Of-Test-Cases.md) and
[S4-TST-02](./S4-TST-02-Payment-and-Balance-Test-Cases.md). Report database
coverage and its blocked UI/PDF cases are recorded in
[S4-TST-03](./S4-TST-03-Report-Test-Cases.md). Those verifications are not
substitutes for the requested integrated journey.

## Required follow-up before issue completion

1. Deploy and verify the merged sales header; add sale-line behavior (#155)
   and run the complete sale/date-price/total flow.
2. Resolve and implement the payment authorization rule, payment form, and
   customer-balance view (#156/#159). Keep unlinked payment allocation blocked
   unless explicitly approved.
3. Implement report UI/API and confirm the Product Master List and
   `JOBHISTORY_VIEW` policy (#157/#158).
4. Provision a designated non-Production Supabase project, synthetic user
   lifecycle, test inbox, and role/right assignments. Never use production
   data or credentials.
5. Free or configure a dedicated Playwright server port and run registration,
   verification, separate approval, login, allow/deny, sale, payment, balance,
   and report cases in one traceable test run. Attach build and sanitized
   evidence to #182.

Confirmed failures should be filed as separate defect issues with reproducible
steps, expected/actual results, tested build, environment, severity, and
sanitized evidence. Keep policy-dependent cases blocked rather than inferring
behavior.
