# S4-UIX-05 — Final UI Consistency and Usability Review

**Project:** Hope, Inc. ERP System  
**Issue:** [#172 — Final UI consistency and usability review](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/172)  
**Review date:** 2026-12-09  
**Source snapshot:** branch `task/S4-UIX-05]-Final_UI`, commit `b318d1d`  
**Review type:** Read-only UI consistency and usability review  
**Reviewer:** UI/UX review pass

---

## A. Executive summary

The application has a coherent visual foundation: the same teal accent, sidebar shell, card treatment, table styling, status pills, button classes, and responsive breakpoints are reused across Customers, Products, Human Resources, User Management, and the shared module shell. The public entry points (landing page, sign-in, registration, password reset) render cleanly at 1440 px, 834 px, and 390 px and share a consistent modal-dialog pattern.

The review is not clean. One required screen — the Superadmin Audit Viewer — does not exist, and two modules (Sales and Reports) render only an acknowledged placeholder. Those are implementation gaps rather than visual defects, but they mean a third of the requested surface could not be reviewed as built. The remaining confirmed findings are concentrated in four areas: an unreadable No Access page, a navigation/role mismatch that sends Admins into that page, destructive-action language that does not match the soft-delete behaviour, and dialog/empty-state details that break the otherwise consistent pattern.

Twelve findings are recorded: **P0 = 1, P1 = 3, P2 = 7, P3 = 1.** The most consequential single defect is the No Access page, which renders dark text on a dark card (`#10222e` on `#18252c`) and is effectively unreadable for exactly the users who hit it. The most consequential structural gaps are the missing Audit Viewer and the Sales/Reports placeholders.

No production code, schema, API, authentication, or business logic was modified. No account was created, promoted, or bypassed. Authenticated screens were reviewed from source only; public pages were reviewed in a real browser at three viewport widths.

---

## B. Scope and methodology

### B.1 Scope

| Area | Included |
| --- | --- |
| Modules | Customers, Products, Human Resources (Employees, Jobs, Departments, HR navigation), Sales, Reports, User Management |
| Superadmin surface | Audit Viewer |
| Cross-cutting | Navigation, layout, typography, spacing, controls, labels, terminology, colour, visual consistency, responsive behaviour, interface states, role-dependent visibility |
| Out of scope | Penetration testing, access-control bypass, data mutation, schema/API/business-logic changes, production deployment |

Visual observations are kept separate from functional and authorization concerns. Missing screens and role-policy questions are recorded as implementation gaps or open questions, not as visual defects.

### B.2 Method

1. Read Issue #172 and the repository structure to confirm scope and conventions.
2. Mapped routes and components: `web/app/dashboard/[module]/page.tsx`, `web/app/dashboard/page.tsx`, `web/app/dashboard/users/page.tsx`, `web/components/*`, and `web/lib/dashboard-policy.mjs`.
3. Inspected component source for layout structure, labels, empty/loading/error states, confirmation behaviour, role-conditional rendering, and terminology.
4. Inspected `web/app/globals.css` for design tokens, typography, spacing, focus styling, breakpoints, and the registration/dialog shells.
5. Ran the application locally and captured the public pages at 1440×900, 834×1112, and 390×844 with Playwright Chromium.
6. Measured computed styles in the browser for the No Access finding, the dialog focus finding, the document title, and the footer text.
7. Cross-checked implementation status against the relevant open issues (#154–#161, #172) and existing Sprint 3 review conventions.

### B.3 Evidence standard

- **Runtime-verified:** public pages and styles observable without authentication.
- **Source-verified:** authenticated ERP screens and states that could not be opened without an authorized test account.
- **Not verified:** interactions that require authenticated data, such as submitting forms, confirming deletes, or viewing audit rows.

No screenshot, annotation, or measured value in this report was fabricated.

### B.4 Limitations

- No authorized test credentials were available, so Customers, Products, Human Resources, User Management, Sales, Reports, and the Audit Viewer could not be opened as an authenticated user. Their visual states are source-verified only.
- The Superadmin Audit Viewer does not exist in the repository, so it could neither be rendered nor reviewed.
- Sales and Reports exist only as the shared module placeholder, so no operational or report screens were available.
- No applicable Hope ERP Student Guide was found in the repository or reviewed reference folders. Requirements were therefore taken from issue text and existing design/handoff documents.
- The local development server and the repository's own test suite were used only for observation. Two pre-existing unit tests fail in this snapshot (`department` handler test and `job-crud` migration test); they are unrelated to this review and are not counted as UI findings.

---

## C. Screen inventory

| Module | Screen / state | Route or component | Implemented | Review method | Status |
| --- | --- | --- | --- | --- | --- |
| Public | Landing page | `web/components/landing-page.tsx` | Yes | Runtime, 3 widths | Reviewed |
| Public | Sign-in dialog | `/login` + `landing-page.tsx` | Yes | Runtime, 3 widths | Reviewed |
| Public | Registration dialog | `/register` | Yes | Runtime, 3 widths | Reviewed |
| Public | Forgot password | `/forgot-password` | Yes | Runtime, 3 widths | Reviewed |
| Public | No access | `/no-access` | Yes | Runtime, 3 widths | Reviewed — defect F-03 |
| Public | Email verification / auth callback | `web/app/auth/*` | Yes | Source | Source-verified |
| Dashboard | Module tiles and quick actions | `web/app/dashboard/page.tsx` | Yes | Source | Source-verified |
| Dashboard | Sidebar shell | `web/components/dashboard-sidebar.tsx` | Yes | Source | Source-verified — defect F-04 |
| Customers | List, search, status tabs, create/edit, deactivate/restore, empty/loading/error | `web/components/customer-list.tsx` | Yes | Source | Source-verified — F-07, F-08, F-12 |
| Products | List, search, status tabs, create/edit, deactivate/restore, price history | `web/components/product-list.tsx`, `price-history.tsx` | Yes | Source | Source-verified — F-07, F-08, F-09, F-12 |
| Human Resources | HR parent redirect | `hr-submodule-navigation.tsx` | Yes | Source | Source-verified |
| Human Resources | Employee list, search, filters | `employee-list.tsx` | Yes | Source | Source-verified — F-10 |
| Human Resources | Job list, create/edit, delete/restore | `job-list.tsx` | Yes | Source | Source-verified — F-07, F-08 |
| Human Resources | Department list, create/edit, delete/restore | `department-list.tsx` | Yes | Source | Source-verified — F-07, F-08, F-12 |
| Human Resources | Employee profile, job history, salary history | — | No | — | Not implemented |
| Sales | Module screen | `page.tsx` fallback | Placeholder | Source | Gap F-02 |
| Reports | Module screen | `page.tsx` fallback | Placeholder | Source | Gap F-02 |
| User Management | Directory, add user, edit, rights, approvals | `user-management.tsx`, `rights-management.tsx`, `superadmin-approval-panel.tsx` | Yes | Source | Source-verified — F-08 |
| Audit Viewer | Superadmin audit log | — | No | — | Gap F-01 |

---

## D. Findings summary

| ID | Priority | Module | Finding | Type |
| --- | --- | --- | --- | --- |
| S4-UIX-05-001 | **P0** | Audit Viewer | Required Superadmin Audit Viewer does not exist; `/dashboard/audit` returns 404 | Implementation gap |
| S4-UIX-05-002 | **P1** | Sales, Reports | Both modules render only the shared "not implemented" placeholder | Implementation gap |
| S4-UIX-05-003 | **P1** | Global / No Access | No Access page renders dark text on a dark card and is unreadable | Visual defect |
| S4-UIX-05-004 | **P1** | Navigation | Admins see a System Settings link that only Superadmins may open | Role/navigation defect |
| S4-UIX-05-005 | **P2** | Landing | Footer shows mojibake `Â© 2026 Hope, Inc.` | Visual defect |
| S4-UIX-05-006 | **P2** | Global | Browser title is `Create Next App` and metadata is the generator default | Metadata defect |
| S4-UIX-05-007 | **P2** | Customers, Products, Departments, Jobs | "Delete" is used for soft-deactivation, with inconsistent success copy | Terminology defect |
| S4-UIX-05-008 | **P2** | All CRUD modules | Destructive confirmations use native `window.confirm` instead of the designed dialog | Interaction consistency |
| S4-UIX-05-009 | **P2** | Products | Price History dialog lacks Escape/backdrop close, focus containment, and save confirmation | Accessibility / interaction |
| S4-UIX-05-010 | **P2** | Human Resources | Employee list renders an Actions column with no actions in any row | Visual defect |
| S4-UIX-05-011 | **P2** | Public auth | Auth dialog opens with focus on the Close button, leaving a persistent orange focus ring | Accessibility / visual |
| S4-UIX-05-012 | **P3** | Customers, Products, Departments | Empty-state copy gives wrong guidance on the Inactive tab | Copy defect |

**Priority rules used in this review**

- **P0** — a required screen is entirely absent with no user-facing explanation, so the deliverable cannot be reviewed or used.
- **P1** — a primary workflow is unavailable or a user is led into a broken/forbidden path; recovery is not possible without developer help.
- **P2** — a visible defect or inconsistency in a working flow; a workaround exists but the result does not meet the stated design standard.
- **P3** — a minor copy or polish issue with no meaningful task impact.

---

## E. Detailed findings

### S4-UIX-05-001 — Superadmin Audit Viewer does not exist

**Priority: P0.** The review was asked to cover the Superadmin-only Audit Viewer. There is no route, component, navigation entry, or API for it. A Superadmin who guesses `/dashboard/audit` receives `notFound()` because the slug is not in `MODULES` and is not the special-cased `system-settings` slug.

**Module:** Audit Viewer (Superadmin)  
**Screen:** Expected audit log viewer with filters, pagination, and read-only rows.

**Observed:** No `web/app/dashboard/audit` directory; `web/lib/dashboard-policy.mjs` defines only CUSTOMER, PRODUCT, HR, SALES, REPORTS, and DEPARTMENT. `web/app/dashboard/[module]/page.tsx:32` rejects any other slug. Issue #161 (S4-DEV-08) remains open.

**Expected:** An authenticated, Active, Approved, unblocked Superadmin can open a read-only audit viewer with date/actor/entity/action filters and newest-first pagination, per Issue #161.

**Evidence:** Repository tree, `web/lib/dashboard-policy.mjs:1–38`, `web/app/dashboard/[module]/page.tsx:29–32`, Issue #161.

**Reproduction (source):** Open `/dashboard/audit` as a Superadmin → `notFound()` (404). Inspect the sidebar → no Audit link.

**Recommendation:** Deliver the viewer under the S4-DEV-08 contract, then re-run this review against the built screen. Until then, the Audit Viewer portion of #172 is blocked.

**Follow-up:** Already tracked by #161. No new issue needed.

---

### S4-UIX-05-002 — Sales and Reports are placeholders

**Priority: P1.** Both modules are present in navigation and route as real modules, but their content is the shared fallback: description, effective permission labels, and the sentence "Module operations and reports are not implemented yet." The placeholder is honest and does not mislead, which is why this is P1 rather than P0, but neither module can perform its stated purpose.

**Module:** Sales, Reports  
**Screen:** `/dashboard/sales`, `/dashboard/reports`

**Observed:** `web/app/dashboard/[module]/page.tsx:180–203` renders `.dashboard-module-placeholder` for any implemented module code that is not CUSTOMER, PRODUCT, or DEPARTMENT. Sales and Reports never reach a transactional or reporting screen.

**Expected:** Sales transaction entry/detail and the report set described in the module definitions and Issues #154–#159.

**Evidence:** `web/lib/dashboard-policy.mjs:20–31`; `web/app/dashboard/[module]/page.tsx:180–203`; open Sales/Reports issues referenced in the issue tracker.

**Reproduction (source):** Open `/dashboard/sales` or `/dashboard/reports` with module access → placeholder with permission list and "not implemented" notice.

**Recommendation:** Treat the two modules as unimplemented for release planning. Keep the placeholder copy; it correctly sets expectations. Re-review when the screens land.

**Follow-up:** Already covered by the open Sales and Reports developer issues; no duplicate issue needed.

---

### S4-UIX-05-003 — No Access page is unreadable

**Priority: P1.** This page is the recovery path for every forbidden route, including the System Settings mismatch in F-04. It renders near-black text on a near-black card, so the user cannot read why access was denied or what to do next. This is a hard visual failure of a safety screen.

**Module:** Global / authentication shell  
**Screen:** `/no-access` at all three widths

**Observed:** Computed background of `.registration-card` is `rgb(24, 37, 44)` (`#18252c`) and computed text colour is `rgb(16, 34, 46)` (`#10222e`) — a contrast ratio of about 1.0:1, far below the 4.5:1 minimum for body text. The heading and paragraph are effectively invisible. The same shell is used by the "Module unavailable" and "Dashboard unavailable" error states.

**Expected:** Light body text (`#edf4f6`) on the dark card, matching `/login` and `/forgot-password`, which compute to `rgb(237, 244, 246)`.

**Cause:** `.registration-page` at `web/app/globals.css:67–86` redefines the dark theme variables including `--text: #edf4f6`, but the rule never sets `color: var(--text)`. `.registration-card` also does not set a colour. Text therefore inherits the light-theme `--text` (`#10222e`) computed on `body` at `web/app/globals.css:42–44`. The auth dialogs escape this because `.home-auth-dialog` explicitly sets `color: var(--text)` at `web/app/globals.css:2306`.

**Evidence:** `docs/design/reviews/s4-uix-05/screenshots/desktop/no-access.png`, `tablet/no-access.png`, `mobile/no-access.png`; computed-style measurement recorded in `annotations/implementation-inventory.md`.

**Reproduction:** Open `http://127.0.0.1:3000/no-access` in a browser → dark card, unreadable dark text.

**Recommendation:** Add `color: var(--text)` to `.registration-page` (or set it on `.registration-card`). This fixes `/no-access`, `/auth/callback`, `/auth/verify-email`, and the dashboard/module error states in one change. This is a production code fix and is outside this review's allowed changes; it should be a developer follow-up.

**Follow-up:** [#264](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/264).

---

### S4-UIX-05-004 — Admins see a System Settings link they cannot open

**Priority: P1.** The sidebar shows System Settings to both Admin and Superadmin, but the module route allows only Superadmin. An Admin who clicks it is redirected to `/no-access`, which is itself unreadable (F-03). The user is trapped in a dead end with no explanation.

**Module:** Navigation / System Settings  
**Screen:** Sidebar, `/dashboard/system-settings`

**Observed:** `web/components/dashboard-sidebar.tsx:59–64` adds the link when `access.role === "Superadmin" || access.role === "Admin"`. `web/app/dashboard/[module]/page.tsx:95–100` redirects to `/no-access` when the slug is `system-settings` and `access.role !== "Superadmin"`.

**Expected:** Either the link is shown only to Superadmins, or Admins are given a read-only System Settings view. The navigation and the route must agree.

**Evidence:** `dashboard-sidebar.tsx:59–64`; `[module]/page.tsx:95–100`.

**Reproduction (source):** Sign in as Admin → click System Settings → redirect to `/no-access` → unreadable page.

**Recommendation:** Gate the sidebar entry on `access.role === "Superadmin"` until an Admin-level view exists. Confirm the intended policy with the product owner; this review does not assume which side is correct.

**Follow-up:** [#265](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/265); pair with F-03 (#264).

---

### S4-UIX-05-005 — Footer mojibake on the landing page

**Priority: P2.** A visible encoding defect on the most public screen undermines trust in an ERP product. It is cosmetic and does not block a task, so P2.

**Module:** Public landing  
**Screen:** Footer

**Observed:** The footer reads `Â© 2026 Hope, Inc. All rights reserved.` — the UTF-8 bytes for `©` were decoded as Latin-1 and then re-encoded.

**Expected:** `© 2026 Hope, Inc. All rights reserved.`

**Evidence:** `web/components/landing-page.tsx:90`; live text check returned the same string.

**Reproduction:** Open `/` and read the footer.

**Recommendation:** Replace `Â©` with `©` (or `&copy;`). One-line fix.

**Follow-up:** [#269](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/269) covers F-05 and F-06 together.

---

### S4-UIX-05-006 — Browser title and metadata are generator defaults

**Priority: P2.** Every page presents `Create Next App` in the tab, history, bookmarks, and shared links. This is a branding and findability defect on an otherwise branded product. It is also an accessibility/orientation issue for screen-reader users who navigate by tab title.

**Module:** Global  
**Screen:** All pages

**Observed:** `web/app/layout.tsx:17–18` sets `title: "Create Next App"` and `description: "Generated by create next app"`. Live `document.title` on `/login` is `Create Next App`.

**Expected:** A product title such as `Hope, Inc. ERP` with a page-specific suffix, and a real description.

**Evidence:** `web/app/layout.tsx:17–18`; live title check.

**Reproduction:** Open any route and read the browser tab.

**Recommendation:** Set a root metadata title template and per-route titles for at least the public and dashboard shells.

**Follow-up:** [#269](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/269) covers F-06 and F-05 together.

---

### S4-UIX-05-007 — "Delete" means "deactivate", with inconsistent success copy

**Priority: P2.** The control says Delete, the confirmation says "This will only deactivate…", and the success message flips between "deleted" and "deactivated" by module. Users cannot tell whether a record is recoverable, which is exactly the ambiguity a destructive action must avoid. Data is recoverable, so this is P2 rather than P0.

**Module:** Customers, Products, Departments, Jobs  
**Screen:** Row actions, confirmation, success banner

**Observed:**
- Customer success: `Customer deactivated.` (`customer-list.tsx:364`).
- Product success: `Product deleted.` (`product-list.tsx:277`).
- Product confirmation: `Delete …? This will only deactivate the product.` (`product-list.tsx:237–238`).
- Row buttons and the legend use `Delete` in all four modules.

**Expected:** One term per concept. If the action is reversible, label it `Deactivate` and confirm with `Deactivate …? You can restore it later.` Reserve `Delete` for permanent removal.

**Evidence:** `customer-list.tsx:364`; `product-list.tsx:237–238,277`; `department-list.tsx:223`; `job-list.tsx:230`.

**Reproduction (source):** Deactivate a customer and a product → different success nouns for the same operation.

**Recommendation:** Standardise on `Deactivate`/`Restore` across Customers, Products, Departments, and Jobs, and update the status-tab legend accordingly.

**Follow-up:** [#266](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/266).

---

### S4-UIX-05-008 — Native `window.confirm` for destructive actions

**Priority: P2.** Destructive confirmations use the browser's unstyled `window.confirm` in six components. It works, but it breaks the design system, cannot show record context, cannot be styled or localised, and is inconsistent with the application's own modal/dialog patterns.

**Module:** Customers, Products, Price History, Departments, Jobs, User Management, Superadmin approvals  
**Screen:** All destructive actions

**Observed:** `window.confirm` at `customer-list.tsx:320`, `product-list.tsx:240`, `price-history.tsx:211`, `department-list.tsx:223`, `job-list.tsx:230`, `user-management.tsx:151,222`, and `superadmin-approval-panel.tsx:105`.

**Expected:** A shared confirmation dialog using the existing `.um-overlay`/`.um-modal` pattern, with the record name, the consequence, a destructive-styled primary button, and a cancel action.

**Evidence:** Grep of `window.confirm` across `web/components`.

**Reproduction (source):** Trigger any Delete/Block/Approve action → browser-native confirm.

**Recommendation:** Introduce one reusable `ConfirmDialog` component and replace the eight call sites. This is a development task; the review records it rather than changing code.

**Follow-up:** [#267](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/267).

---

### S4-UIX-05-009 — Price History dialog accessibility and feedback

**Priority: P2.** The Price History dialog is the only modal besides User Management, and it does not meet the interaction standard the rest of the shell implies. Users cannot dismiss it with Escape or a backdrop click, keyboard focus is not contained, and saving gives no success confirmation.

**Module:** Products → Price History  
**Screen:** Price History modal

**Observed:**
- `role="dialog"` and `aria-modal="true"` are set (`price-history.tsx:257–259`), but there is no `keydown` Escape handler and no backdrop click handler; the outer `.um-overlay` has no `onClick`.
- No focus trap; `autoFocus` is placed on the date field inside the add/edit form.
- Save success sets no success message; only `formError` exists. The list refreshes silently.

**Expected:** Escape and backdrop close, focus contained within the dialog and returned to the trigger on close, and a visible "Price saved" confirmation in the same banner style used by the list screens.

**Evidence:** `price-history.tsx:254–340`; compare `user-management.tsx:132–136`, which does implement Escape.

**Reproduction (source):** Open Price History → press Escape or click the backdrop → dialog remains open. Save a price → no confirmation text.

**Recommendation:** Reuse the User Management Escape pattern, add backdrop dismissal, add a focus trap (or use the native `<dialog>` element as the landing page does), and add a success banner.

**Follow-up:** [#268](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/268).

---

### S4-UIX-05-010 — Employee list has an empty Actions column

**Priority: P2.** The employee table advertises an Actions column but every row renders an empty cell. The column header is the last thing a user reads, so it looks like a broken or unfinished screen.

**Module:** Human Resources → Employees  
**Screen:** Employee list table

**Observed:** `<th scope="col">Actions</th>` at `employee-list.tsx:232`; every row ends with `<td />` at `employee-list.tsx:263`. No edit, view, or restore control exists for employees.

**Expected:** Either implemented employee actions or no Actions column.

**Evidence:** `employee-list.tsx:217–264`.

**Reproduction (source):** Open the Employee list → Actions header with blank cells.

**Recommendation:** Remove the column until employee actions are implemented, or add the intended actions. Removing it is the lower-risk interim fix.

**Follow-up:** [#270](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/270), which also covers F-11.

---

### S4-UIX-05-011 — Auth dialog opens with focus on the Close button

**Priority: P2.** Opening Sign in or Register places keyboard focus on the `×` Close button, which immediately paints a 3 px orange focus ring. Visually it looks like an error or a selected control, and keyboard users must tab past it to reach the email field.

**Module:** Public authentication  
**Screen:** `/login`, `/register` dialogs

**Observed:** Live check after opening `/login`: `document.activeElement` is `BUTTON:Close`. The `:focus-visible` rule at `web/app/globals.css:61–64` applies a `3px solid var(--sun)` outline. The Close button is the first focusable element in the dialog markup (`landing-page.tsx:105–112`).

**Expected:** Initial focus on the first form field (`Email address`) or on the dialog heading, with the Close button reachable by Tab and no decorative ring on open.

**Evidence:** Live computed focus check; `landing-page.tsx:105–112`; `globals.css:61–64`; screenshots `desktop/login.png` and `desktop/register.png`.

**Reproduction:** Open `/login` → note the orange ring around `×` → press Tab → focus moves to Email, not the reverse.

**Recommendation:** Move the Close button after the form in DOM order, or explicitly focus the email input when the dialog opens. Keep the focus-visible ring for deliberate keyboard navigation.

**Follow-up:** [#270](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/270), which also covers F-10.

---

### S4-UIX-05-012 — Empty-state copy gives wrong guidance on Inactive

**Priority: P3.** When the Inactive tab has no records, the empty state tells the user to "clear the filters to see inactive customers/products", but clearing the filters resets the tab to Active. The copy is self-contradictory, though the user can still recover by switching tabs.

**Module:** Customers, Products, Departments  
**Screen:** Empty state under Inactive/All tabs

**Observed:**
- `customer-list.tsx:206–217`: on the Inactive tab with no search, `hasActiveFilters` is true (status ≠ active), so the heading becomes "No customers match your filters." and the description says "…clear the filters to see inactive customers." Clearing resets to Active.
- `product-list.tsx:186–192`: same pattern.
- `department-list.tsx:403–404`: always "No departments found / Try a different search or filter." even when neither is set.

**Expected:** Copy that matches the active tab: "No inactive customers." with "Inactive customers will appear here after they are deactivated."

**Evidence:** Cited line ranges.

**Reproduction (source):** Set the Inactive tab on an empty data set → read the guidance.

**Recommendation:** Derive the empty heading/description from the status filter rather than from `hasActiveFilters`, and give Departments a filter-aware empty state.

**Follow-up:** [#266](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/266) covers F-12 and F-07 together.

---

## F. Cross-cutting visual consistency assessment

| Dimension | Assessment | Notes |
| --- | --- | --- |
| Colour and tokens | Consistent | Teal `--accent`, sun accent, soft surfaces, and danger red are applied uniformly in the dashboard shell. |
| Typography | Consistent | Shared scale (`clamp` headings, 0.88–0.94 rem controls) across modules. Public pages use a different font stack by design. |
| Spacing and layout | Consistent | `.um-page` grid, `.um-content` padding, and card radii match across modules. |
| Controls | Mostly consistent | Primary/ghost/row-action classes are reused. Native `window.confirm` is the visible exception (F-08). |
| Labels and terminology | Inconsistent | Delete/deactivate drift (F-07); "Actions" column without actions (F-10). |
| Interface states | Good coverage | Loading, unavailable, empty, success, and error states exist on list screens. Price History lacks a success state (F-09). |
| Responsive behaviour | Functional | Sidebar collapses at 700 px; tables scroll horizontally inside `.um-table-wrap`; public dialogs fit at 390 px. Wide tables require horizontal scroll on mobile, which is an accepted pattern here. |
| Role-dependent visibility | Partially correct | Employee admin fields are hidden for Users; Department tabs are admin-gated. System Settings is the clear mismatch (F-04). |
| Accessibility | Partial | Dialog `aria-labelledby` is present and focus-visible styling exists. Focus placement (F-11) and dialog dismissal (F-09) fall short. |
| Public polish | Mostly good, two visible defects | Footer mojibake (F-05) and generator title (F-06). |

---

## G. Role-dependent visibility matrix

| Element | User | Admin | Superadmin | Assessment |
| --- | --- | --- | --- | --- |
| Customers / Products / HR / Sales / Reports nav | By module right | By module right | By module right | Consistent with `hasModuleAccess` |
| Departments link | By module right | By module right | By module right | Consistent |
| Employee Status/Stamp columns | Hidden | Shown | Shown | Correctly gated (`employee-list.tsx:228–231`) |
| Department status tabs | Hidden | Shown | Shown | Correctly gated |
| User Management link | Hidden | Shown | Shown | Matches `/dashboard/users` gating |
| System Settings link | Hidden | **Shown** | Shown | **Mismatch — route requires Superadmin (F-04)** |
| Audit Viewer link | — | — | **Absent** | **Missing screen (F-01)** |
| Job Status/Stamp columns | Shown | Shown | Shown | Needs policy confirmation (see H.1) |

---

## H. Open questions (not defects)

### H.1 Should Users see Job Status and Stamp?

`job-list.tsx:415–416` always renders Status and Stamp headers and cells, while `employee-list.tsx` hides the equivalent administrative columns from Users. The jobs API returns `status` and `stamp` to all authorized roles (`web/app/api/jobs/route.ts:195–197`) but withholds `is_deleted` and inactive rows from non-admins. This may be deliberate, since a job's status is operationally relevant. Confirm the intended policy before changing it; this review does not classify it as a defect.

### H.2 Is Human Resources supposed to expose an employee profile and job history?

The module description mentions "Employees, jobs, and job history management" (`dashboard-policy.mjs:18`), but no profile, job-history, or salary screen exists. Sprint 3 review material already recorded these as gaps. Confirm whether they are still in scope for this sprint.

### H.3 What is the intended System Settings content?

The page currently only gates access; no settings UI is implemented. If Admins are meant to use it, define the Admin-visible subset; otherwise hide the link from Admins.

---

## I. Follow-up issues

Every actionable finding is now tracked in the repository issue tracker. The table below maps each finding to its issue. The full tracking record, including verification notes and open policy questions, is in `follow-up-issues/proposed-fixes.md`.

| Issue | Title | Covers | Priority |
| --- | --- | --- | --- |
| [#264](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/264) | Fix unreadable No Access page contrast | F-03 | P1 |
| [#265](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/265) | Align System Settings sidebar visibility with route access | F-04 | P1 |
| [#266](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/266) | Standardise soft-delete terminology and inactive-tab empty states | F-07, F-12 | P2 / P3 |
| [#267](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/267) | Replace native window.confirm with the shared confirmation dialog | F-08 | P2 |
| [#268](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/268) | Improve Price History dialog dismissal, focus, and save feedback | F-09 | P2 |
| [#269](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/269) | Fix footer copyright encoding and default page metadata | F-05, F-06 | P2 |
| [#270](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/270) | Fix empty Employee Actions column and auth dialog initial focus | F-10, F-11 | P2 |

Two areas were already tracked and were not duplicated:

- Audit Viewer — [#161 [S4-DEV-08] Audit log viewer for Superadmin](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/161), open.
- Sales and Reports — [#154](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154), [#155](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/155), [#156](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/156), [#157](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/157), [#158](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/158), and [#159](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/159), all open.

Each new issue references #172 and PR #241 as related work. None uses a closing keyword, so the parent issue will not be closed automatically when a follow-up fix merges. #265 deliberately leaves the Admin access policy open until the product owner confirms it.

---

## J. Evidence index

| Evidence | Location |
| --- | --- |
| Landing, login, register, forgot password, no access — desktop 1440×900 | `docs/design/reviews/s4-uix-05/screenshots/desktop/` |
| Same pages — tablet 834×1112 | `docs/design/reviews/s4-uix-05/screenshots/tablet/` |
| Same pages — mobile 390×844 | `docs/design/reviews/s4-uix-05/screenshots/mobile/` |
| Source/line citations for every finding | `docs/design/reviews/s4-uix-05/annotations/implementation-inventory.md` |
| Computed-style measurements (No Access, title, footer, focus) | `docs/design/reviews/s4-uix-05/annotations/implementation-inventory.md` |

---

## K. Overall assessment

The shared shell and design tokens give the product a credible, consistent visual identity. The remaining problems are not a redesign; they are a short list of targeted fixes. The highest-value work is to fix the No Access contrast bug, align the System Settings navigation with its access rule, standardise the soft-delete vocabulary, and replace the native confirms. Delivering the Audit Viewer and the Sales/Reports modules is the larger remaining scope and is already tracked separately.

**Review status:** Complete for the available snapshot, with authenticated runtime verification still outstanding because no authorized test account was provided. All twelve findings are tracked: seven new issues (#264–#270) cover the visual, copy, and interaction findings, and the Audit Viewer (#161) and Sales/Reports (#154–#159) work stays on its existing issues.

**Definition-of-done remainder:** PR #241 carries this review and links the follow-up issues. Obtain peer review and merge to `main` after the P0/P1 items are scheduled or resolved. The two P1 visual and navigation findings are tracked as [#264](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/264) and [#265](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/265).
