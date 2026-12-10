# S1-TST-06: Sprint 1 Quality Summary and Permission Retest

**Tester:** Joshua Morning Lazaro

**Original report date:** November 21, 2026

**Sprint:** Sprint 1 (Week 2)

## 1. Executive Summary

The earlier report described a critical role-based access-control defect as open,
but did not include retained request evidence or an itemized test log. The
reported access was not reproduced during a local retest using an approved
standard User in the isolated non-production project. This result applies only
to the tested revision; it does not certify production or an earlier deployment.

The previous report's personal account identifier and placeholder instruction
have been removed. The reported issue is recorded below as **not reproduced**,
not as a confirmed fix.

## 2. Defect Log

### Historical report: standard User access to User Management

- **Related issue:** #35 (closed by PR #117)
- **Defect tracking:** #35 is the permission-matrix test task, not a separate
  security-defect issue. No defect issue was opened because the behavior was
  not reproduced and the earlier report did not provide evidence to confirm it.
- **Severity in the original report:** Critical; not independently confirmed
- **Retest account:** Approved standard User in the isolated non-production
  project. No account identifier or credentials are recorded here.
- **Retest revision:** `de4b4aa`

**Retest steps and results**

1. Request `GET /api/admin/users` without an authenticated session.
   - Expected: `401 Unauthorized`.
   - Observed: `401`.
2. Sign in as the approved standard User and request `GET /api/admin/users`.
   - Expected: `403 Forbidden`.
   - Observed: `403`.
3. While signed in as that User, navigate directly to
   `/dashboard/users`.
   - Expected: access denied and no User Management content.
   - Observed: redirected to `/no-access`; the page displayed "No access,"
     not the User Management page.

The repeatable test retains only HTTP status codes and the final page outcome;
it does not save response bodies, credentials, or account identifiers.

**Status:** Not reproduced on the retest revision. These checks do not prove
the behavior of any production deployment or establish that the earlier
reported behavior was fixed.

## 3. Verification

The permanent Playwright test for the unauthenticated API, standard-User API,
and direct page access is included in
[permissions.spec.ts](../../../web/tests/permissions.spec.ts). It passed both cases
locally against the application at revision `de4b4aa`. All four browser tests
passed in [GitHub Actions run #11](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47527978302)
on PR commit `79cf6c9`.

Other local verification on revision `de4b4aa`:

| Command (run from `web/`) | Result |
| --- | --- |
| `npm test` | Passed: 275/275 |
| `npm run test:e2e` | Passed: 2/2 |
| `npm run test:e2e -- tests/permissions.spec.ts` | Passed: 2/2 |
| `npm run lint -- tests/permissions.spec.ts` | Passed |
| [GitHub Actions Web smoke run #11](https://github.com/SKCuarte/2BSIT-2_AltF4Project/actions/runs/47527978302) on `79cf6c9` | Passed: 4/4 |

One initial focused browser attempt received a successful sign-in API response
but did not navigate from the login page. The existing smoke suite was then
rerun and passed its normal sign-in, Dashboard, and reload flow. The navigation
observation was not reproduced and is not recorded as a confirmed defect.

## 4. Quality Metrics

| Verified scope | Executed | Passed | Failed |
| --- | ---: | ---: | ---: |
| Permission Playwright cases | 2 | 2 | 0 |
| Protected outcomes checked (401, 403, `/no-access`) | 3 | 3 | 0 |
| Existing browser smoke tests | 2 | 2 | 0 |
| PR CI browser suite (run #11) | 4 | 4 | 0 |
| Web unit tests | 275 | 275 | 0 |

The earlier total of 9 test cases (7 passed, 2 failed) is excluded from these
verified totals because no case-by-case results were supplied. No confirmed
permission defect was reproduced in this retest; a defect resolution rate is
therefore not applicable.

## 5. Scope and Follow-up

The retest used the isolated non-production project and did not test a
production deployment, database-level access using a separate client, or
positive access by an Admin/Superadmin account. If the reported behavior is
reproduced in an authorized environment, record the exact revision, role,
redacted request, response status, and page outcome in a tracked defect issue.
