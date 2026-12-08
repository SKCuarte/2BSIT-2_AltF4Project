# Follow-up Issue Map

No issue or pull request was created or modified. Existing issue status was checked read-only on 2026-12-09.

| Finding ID | Finding title | Priority | Related existing issue(s) | Existing status | Recommended new issue title | Required clarification | Suggested resolution |
|---|---|---:|---|---|---|---|---|
| UIX5-SAL-001 | Sales opens to a module placeholder | P1 | #154, #155, #160 | Open | — | Confirm any Sales read-access policy gaps in developer tasks | Complete Sales list/header, line-item, soft-delete, and rights tasks, then review screens in safe test environment |
| UIX5-REP-001 | Reports opens to a module placeholder | P1 | #157, #158 | Open | — | Confirm any report calculation or Top N rules unresolved in implementation | Implement seven read-only reports with individual rights, supported filters, empty states, and authorized Print/PDF output |
| UIX5-HR-001 | Employee profile and Job History are not available | P1 | #151, #152, #153 | Open | — | Confirm role visibility and any Admin/Superadmin field distinctions | Add profile and effective-dated history only after enforcing JOBHISTORY_VIEW on every history/salary read |
| UIX5-HR-002 | “Sep Date” is abbreviated | P3 | #148 / merged PR #230; #149 and #150 | #148 closed; PR #230 merged and approved; create/edit work is present on main | — | None; prefer full wording in the existing Employee UI | Use “Separation Date” in a later approved copy pass |
| UIX5-CUS-001 | Customer Address is required without a confirmed rule | P2 | #177 regression task is open; no matching requirement issue surfaced in search | #177 open | Confirm which customer fields are required during create and edit | Project owner must confirm whether Address is application-level required | Record the rule, then align form/API validation, helper text, and regression checks |
| UIX5-AUD-001 | Superadmin Audit Viewer is not implemented | P1 | #143, #170 | Open | — | DB Admin must confirm approved schema, filters, safe field allowlist, and eligible-account rule | Resolve #143 before implementation; keep before/after values hidden or redacted until safe display is approved |
| UIX5-SHARED-001 | Web README describes implemented modules as placeholders | P2 | No matching documentation issue surfaced | — | Update the web README to match current module implementation | Confirm README should describe main after merged PR #230 | Replace outdated placeholder inventory and recheck as Sales, Reports, and HR capabilities land |
| UIX5-SHARED-002 | Dashboard heading uses awkward wording | P3 | No related issue needed | — | — | None | Change “Welcome to Dashboard” to “Welcome to your dashboard.” in next copy pass |
| UIX5-SHARED-003 | Copyright symbol is malformed on the public entry page | P3 | No matching issue found | — | Fix malformed copyright symbol on the public landing page | None | Replace the visible `Â©` with `©` in the footer text |

## Requirements and review blockers without a separate finding

- No current approved ERP Student Guide was located. The project owner should identify the canonical guide or record that none is available before final guide-conformance sign-off.
- Sprint 4 UIX-01 and UIX-02 PRs are merged and approved. UIX-03 PR #233 is open with changes requested, and UIX-04 PR #236 is open awaiting review. Their approved status must not be inferred until review requirements are resolved.
- Issue #143 explicitly requires DB Admin confirmation before the audit query is implemented. The repository CI fixture and legacy audit SQL are candidates, not confirmation.
- The review itself belongs to open issue #172. Do not close it on the basis of this source-only report if browser, role, responsive, or accessibility evidence is required by the reviewer.

## Issue-search record

- Existing issues #143, #148–#155, #157–#160, and #168–#172 were inspected.
- Searches for customer-entry rules and for “copyright encoding” or “landing page copyright” did not surface matching issues. This is not proof that no related issue exists; check the project board before creating a follow-up.
- No GitHub write operation was performed.
