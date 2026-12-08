# Proposed Follow-up Issues

This is a local review of what should be filed. No GitHub issue was created, edited, or closed during this review.

## Do not duplicate

| Existing issue | Covers | Action |
| --- | --- | --- |
| #161 — S4-DEV-08 Audit log viewer | S4-UIX-05-001 | Already tracked; blocked on implementation, not a new issue. |
| #154–#159 — Sales and Reports | S4-UIX-05-002 | Already tracked; no duplicate needed. |

## Recommended new issues

### 1. Fix unreadable No Access and dashboard error pages

- **Priority:** P1
- **Problem:** `/no-access` renders `#10222e` text on a `#18252c` card. The same shell is used by the dashboard/module error states.
- **Fix:** Set `color: var(--text)` on `.registration-page` or `.registration-card` in `web/app/globals.css`.
- **Acceptance:** No Access heading and body text meet WCAG AA contrast at all widths; the login and no-access cards use the same text colour.
- **Evidence:** `S4-UIX-05-003`.

### 2. Align System Settings navigation with Superadmin-only access

- **Priority:** P1
- **Problem:** Admins see the link but are redirected to `/no-access`.
- **Fix:** Either hide the link from Admins or provide an Admin-visible System Settings view.
- **Acceptance:** Every visible sidebar link opens a page the current role is allowed to use.
- **Evidence:** `S4-UIX-05-004`.
- **Note:** Confirm the intended policy before implementing.

### 3. Standardise soft-delete terminology

- **Priority:** P2 (with a P3 copy sub-item)
- **Problem:** "Delete" performs a reversible deactivation, and success copy mixes "deleted" and "deactivated".
- **Fix:** Use `Deactivate`/`Restore` consistently; align confirmation and success text; make empty-state copy match the active tab.
- **Acceptance:** Customers, Products, Departments, and Jobs use identical verbs; no success message says "deleted" for a reversible action.
- **Evidence:** `S4-UIX-05-007`, `S4-UIX-05-012`.

### 4. Replace native confirms with a shared confirmation dialog

- **Priority:** P2
- **Problem:** Eight call sites use `window.confirm`.
- **Fix:** Add a reusable dialog built on the existing `.um-overlay`/`.um-modal` styles, with record name, consequence, destructive primary action, and cancel.
- **Acceptance:** No `window.confirm` remains; dialogs are keyboard-dismissible and focus-managed.
- **Evidence:** `S4-UIX-05-008`.

### 5. Fix Price History dialog dismissal, focus, and save feedback

- **Priority:** P2
- **Problem:** No Escape/backdrop close, no focus containment, no success message.
- **Fix:** Reuse the User Management Escape pattern, add backdrop dismissal and a focus trap, and show a success banner after save.
- **Acceptance:** Escape and backdrop close the dialog; focus stays inside; a successful save is announced.
- **Evidence:** `S4-UIX-05-009`.

### 6. Fix landing footer encoding and page metadata

- **Priority:** P2
- **Problem:** `Â© 2026` mojibake and `Create Next App` title/description.
- **Fix:** Correct the copyright glyph; add root and per-page metadata.
- **Acceptance:** Footer reads `© 2026 Hope, Inc.`; tabs show a Hope ERP title.
- **Evidence:** `S4-UIX-05-005`, `S4-UIX-05-006`.

### 7. Fix auth dialog initial focus and employee empty Actions column

- **Priority:** P2
- **Problem:** Auth dialog focuses the Close button; Employee list shows an Actions column with no controls.
- **Fix:** Focus the email field (or heading) on open; remove the Employee Actions column until actions exist.
- **Acceptance:** No decorative focus ring on dialog open; no empty Actions column.
- **Evidence:** `S4-UIX-05-011`, `S4-UIX-05-010`.

## Items that are questions, not issues

- Job Status/Stamp visibility for Users (`H.1`).
- Employee profile, job history, and salary scope (`H.2`).
- Intended System Settings content (`H.3`).
