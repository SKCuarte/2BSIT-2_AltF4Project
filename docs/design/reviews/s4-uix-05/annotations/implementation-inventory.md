# Source and Evidence Annotation

This file maps every S4-UIX-05 finding to production source and, where applicable, runtime measurement or screenshot evidence. It is source-based evidence, not an annotated mockup.

**Snapshot:** branch `task/S4-UIX-05]-Final_UI`, commit `b318d1d`.

## Production application (paths relative to repository root)

- Module registry and slugs: `web/lib/dashboard-policy.mjs:1–38`.
- Module dispatcher, placeholders, and role gating: `web/app/dashboard/[module]/page.tsx`.
- Dashboard landing and module tiles: `web/app/dashboard/page.tsx`.
- Sidebar navigation and link visibility: `web/components/dashboard-sidebar.tsx`.
- User Management route gate: `web/app/dashboard/users/page.tsx`.
- Root layout metadata: `web/app/layout.tsx:17–18`.
- Global tokens, shell, focus styling, and dialog rules: `web/app/globals.css`.
- Landing page markup, auth dialog, and footer: `web/components/landing-page.tsx`.
- Customers screen: `web/components/customer-list.tsx`.
- Products screen: `web/components/product-list.tsx`.
- Price History dialog: `web/components/price-history.tsx`.
- Departments screen: `web/components/department-list.tsx`.
- Employees screen: `web/components/employee-list.tsx`.
- Jobs screen: `web/components/job-list.tsx`.
- User Management and rights: `web/components/user-management.tsx`, `web/components/rights-management.tsx`, `web/components/admin-user-provisioning-form.tsx`.
- Superadmin approvals: `web/components/superadmin-approval-panel.tsx`.
- Jobs API role projection: `web/app/api/jobs/route.ts:167–197`.
- Employees API role projection: `web/app/api/employees/route.ts:7,114–153`.

## Runtime evidence

Captured with Playwright Chromium against `http://127.0.0.1:3000` on 2026-12-09.

| Check | Result |
| --- | --- |
| `/no-access` computed `.registration-card` background | `rgb(24, 37, 44)` |
| `/no-access` computed `.registration-card` text | `rgb(16, 34, 46)` |
| `/no-access` computed `h1` colour | `rgb(16, 34, 46)` |
| `/login` computed card text | `rgb(237, 244, 246)` |
| `/forgot-password` card text | `rgb(237, 244, 246)` |
| `document.title` on `/login` | `Create Next App` |
| Footer text on `/login` | `Â© 2026 Hope, Inc. All rights reserved.` |
| Active element after opening `/login` | `BUTTON:Close` |

The contrast difference between `/no-access` and `/login` isolates the cause: `.registration-page` sets the dark variables but not the inherited text colour, while `.home-auth-dialog` sets `color: var(--text)`.

## Screenshot evidence

| File | Page | Viewport |
| --- | --- | --- |
| `screenshots/desktop/landing.png` | `/` | 1440×900 |
| `screenshots/desktop/login.png` | `/login` | 1440×900 |
| `screenshots/desktop/register.png` | `/register` | 1440×900 |
| `screenshots/desktop/forgot-password.png` | `/forgot-password` | 1440×900 |
| `screenshots/desktop/no-access.png` | `/no-access` | 1440×900 |
| `screenshots/tablet/*.png` | same pages | 834×1112 |
| `screenshots/mobile/*.png` | same pages | 390×844 |

## Finding map

| Finding | Runtime evidence | Source evidence |
| --- | --- | --- |
| S4-UIX-05-001 Audit Viewer absent | `/dashboard/audit` not reachable; no route directory | `dashboard-policy.mjs:1–38`; `[module]/page.tsx:29–32`; no `web/app/dashboard/audit`; Issue #161 open |
| S4-UIX-05-002 Sales/Reports placeholders | Not runtime-opened (auth required) | `[module]/page.tsx:180–203`; `dashboard-policy.mjs:20–31` |
| S4-UIX-05-003 No Access unreadable | Computed colours; desktop/tablet/mobile screenshots | `globals.css:42–44,67–86,125–133,2306` |
| S4-UIX-05-004 System Settings mismatch | Source only | `dashboard-sidebar.tsx:59–64`; `[module]/page.tsx:95–100` |
| S4-UIX-05-005 Footer mojibake | Live footer text; `desktop/landing.png` | `landing-page.tsx:90` |
| S4-UIX-05-006 Wrong title | Live `document.title` | `layout.tsx:17–18` |
| S4-UIX-05-007 Delete/deactivate drift | Source only | `customer-list.tsx:364`; `product-list.tsx:237–238,277`; `department-list.tsx:223`; `job-list.tsx:230` |
| S4-UIX-05-008 Native confirms | Source only | `customer-list.tsx:320`; `product-list.tsx:240`; `price-history.tsx:211`; `department-list.tsx:223`; `job-list.tsx:230`; `user-management.tsx:151,222`; `superadmin-approval-panel.tsx:105` |
| S4-UIX-05-009 Price History dialog | Source only | `price-history.tsx:254–340`; compare `user-management.tsx:132–136` |
| S4-UIX-05-010 Empty Actions column | Source only | `employee-list.tsx:232,263` |
| S4-UIX-05-011 Dialog focus on Close | Active-element measurement; login/register screenshots | `landing-page.tsx:105–112`; `globals.css:61–64` |
| S4-UIX-05-012 Empty-state copy | Source only | `customer-list.tsx:206–217`; `product-list.tsx:186–192`; `department-list.tsx:403–404` |

## Reference validation

| Reference | Availability | Effect on review |
| --- | --- | --- |
| Hi-fi mockup (`docs/design/mockups/s1-uix-04/Hi-Fi_mockup.md`) | Present | Used for colour, type, and control expectations. |
| Design-system README and token stylesheet | Present | Used for token and component expectations. |
| Sprint 3 usability review (`docs/design/wireframes/customer-wireframes/Wireframe_Usability-Review/`) | Present | Used for report structure and prior HR gap context. |
| Wireframe handoff notes | Present | Used for terminology and state expectations. |
| Student Guide | Not found in the repository or nearby reference folders | Guide-specific behaviour could not be verified; recorded as a limitation. |
| Approved designs | Sprint 4 approval not evidenced in the issue tracker | Visual comparison against a formally approved baseline cannot be claimed; requirements and issue text take precedence. |
