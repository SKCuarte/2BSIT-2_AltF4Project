# S4-UIX-05 Follow-up Issue Tracking

Tracking record for the findings in the [S4-UIX-05 final UI review](../report/S4-UIX-05-Final-UI-Review.md). It replaces the earlier proposal-only list.

Seven new issues were created in `SKCuarte/2BSIT-2_AltF4Project` and each one was read back through `gh issue view` to confirm it exists. Every new issue references #172 and PR #241 as related work; none uses a closing keyword, so merging a follow-up fix will not auto-close the parent issue. Two areas of work were already tracked and were reused instead of duplicated.

## 1. Newly created GitHub issues

| Issue | Covers | Priority | Title | Tracking status |
| --- | --- | --- | --- | --- |
| [#264](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/264) | S4-UIX-05-003 | P1 | Fix unreadable No Access page contrast | Created, open, verified |
| [#265](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/265) | S4-UIX-05-004 | P1 | Align System Settings sidebar visibility with route access | Created, open, verified; blocked on the policy question in section 5 |
| [#266](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/266) | S4-UIX-05-007, S4-UIX-05-012 | P2 / P3 | Standardise soft-delete terminology and inactive-tab empty states | Created, open, verified |
| [#267](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/267) | S4-UIX-05-008 | P2 | Replace native window.confirm with the shared confirmation dialog | Created, open, verified |
| [#268](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/268) | S4-UIX-05-009 | P2 | Improve Price History dialog dismissal, focus, and save feedback | Created, open, verified |
| [#269](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/269) | S4-UIX-05-005, S4-UIX-05-006 | P2 | Fix footer copyright encoding and default page metadata | Created, open, verified |
| [#270](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/270) | S4-UIX-05-010, S4-UIX-05-011 | P2 | Fix empty Employee Actions column and auth dialog initial focus | Created, open, verified |

No assignee, milestone, or label was set. The repository's existing follow-up issues (#130, #129, #195) carry no labels, so this set follows the same convention rather than assigning ownership.

## 2. Existing issues reused

| Issue | Status | Covers | Reason for reuse |
| --- | --- | --- | --- |
| [#161](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/161) — [S4-DEV-08] Audit log viewer for Superadmin | Open | S4-UIX-05-001 | The missing Audit Viewer is already an open developer deliverable with its own acceptance criteria. A new issue would duplicate it, so this review only records the dependency. |
| [#154](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154)–[#159](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/159) — Sales and Reports developer work | Open | S4-UIX-05-002 | The Sales and Reports placeholders are the current state of work already scheduled across six open issues. No duplicate was created. |

The individual Sales and Reports issues were checked and remain open: #154, #155, #156, #157, #158, and #159.

## 3. Findings grouped into their corresponding issue

| Finding | Priority | Finding summary | Issue | Issue title | Tracking status |
| --- | --- | --- | --- | --- | --- |
| S4-UIX-05-001 | P0 | Superadmin Audit Viewer does not exist | #161 | [S4-DEV-08] Audit log viewer for Superadmin | Already tracked; reused |
| S4-UIX-05-002 | P1 | Sales and Reports render only the shared placeholder | #154–#159 | Sales and Reports developer work | Already tracked; reused |
| S4-UIX-05-003 | P1 | No Access page renders dark text on a dark card | #264 | Fix unreadable No Access page contrast | Created |
| S4-UIX-05-004 | P1 | Admins see a System Settings link that only Superadmins may open | #265 | Align System Settings sidebar visibility with route access | Created; policy confirmation required |
| S4-UIX-05-005 | P2 | Footer shows mojibake `Â© 2026` | #269 | Fix footer copyright encoding and default page metadata | Created |
| S4-UIX-05-006 | P2 | Browser title and description are Next.js defaults | #269 | Fix footer copyright encoding and default page metadata | Created |
| S4-UIX-05-007 | P2 | "Delete" is used for a reversible deactivation, with inconsistent success copy | #266 | Standardise soft-delete terminology and inactive-tab empty states | Created |
| S4-UIX-05-008 | P2 | Destructive actions use native `window.confirm` | #267 | Replace native window.confirm with the shared confirmation dialog | Created |
| S4-UIX-05-009 | P2 | Price History dialog lacks Escape/backdrop close, focus containment, and save feedback | #268 | Improve Price History dialog dismissal, focus, and save feedback | Created |
| S4-UIX-05-010 | P2 | Employee list shows an Actions column with empty cells | #270 | Fix empty Employee Actions column and auth dialog initial focus | Created |
| S4-UIX-05-011 | P2 | Auth dialog opens with focus on the Close button | #270 | Fix empty Employee Actions column and auth dialog initial focus | Created |
| S4-UIX-05-012 | P3 | Inactive-tab empty state gives self-contradictory guidance | #266 | Standardise soft-delete terminology and inactive-tab empty states | Created |

Every actionable finding now maps to an open issue. No finding was left untracked.

## 4. Findings intentionally not tracked

None. All twelve findings are covered by the issues above. The items in section 5 are policy questions rather than defects, and the review did not treat them as work items.

## 5. Unresolved policy questions

These questions were raised in the review. They are not defects and were deliberately not turned into implementation issues, because doing so would have meant assuming a product decision.

1. **System Settings access for Admins.** The sidebar shows the link to Admins but the route permits Superadmins only. Should Admins see no link, or receive a defined Admin-visible settings view? This decision must be recorded on #265 before the fix is implemented.
2. **Job Status and Stamp visibility for Users (H.1).** `job-list.tsx` shows these columns to every role, while the Employee list hides equivalent administrative columns from Users. Confirm whether this is intended.
3. **Employee profile and job history scope (H.2).** The HR module description mentions job history management, but no profile, job-history, or salary screen exists. Confirm whether these remain in scope.
4. **Intended System Settings content (H.3).** The page currently contains no settings UI, only an access gate. This is the same decision as question 1.

## 6. Issue-creation failures and local drafts

None. All seven issues were created successfully on GitHub and their URLs were verified. No draft exists under `follow-up-issues/drafts/`, and no local file is presented as a GitHub issue.

## Verification performed

- Confirmations were read back with `gh issue view` for #264–#270: all are open, all have the intended title, and all reference #172 and PR #241.
- The duplicate search covered the finding IDs, the finding titles, the affected components, and the behaviour keywords. No existing issue covered any of the seven groups.
- #161 and #154–#159 were inspected and left untouched.
