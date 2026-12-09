# S4-UIX-05 Review Materials

This directory contains the local, read-only final UI consistency and usability review deliverables for [S4-UIX-05 #172](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/172).

## Contents

- [Full Markdown review report](report/S4-UIX-05-Final-UI-Review.md)
- [Source and evidence annotation](annotations/implementation-inventory.md)
- [Follow-up issue review and tracking status](follow-up-issues/proposed-fixes.md)
- [Screenshot evidence index](screenshots/README.md)

## Review method in one paragraph

The review inspected the Next.js application source on branch `task/S4-UIX-05]-Final_UI` at commit `b318d1d`, compared the implemented screens against the available design and requirements references, and captured the publicly reachable pages at desktop, tablet, and mobile widths. Authenticated ERP screens could not be opened because no authorized test account was available; those screens were reviewed from source and their states are marked as source-verified, not runtime-verified. No production code, schema, API, authentication, or business logic was changed. No account was created or promoted.

## Directory structure

- `report/` — complete Markdown report with prioritized findings.
- `screenshots/` — real browser captures of public pages at three widths, plus a README explaining coverage and limits.
- `annotations/` — file-and-line evidence map for every finding.
- `follow-up-issues/` — mapping of every finding to its GitHub follow-up issue, including reused issues and open policy questions.

## Headline result

- P0: 1 — the Superadmin Audit Viewer does not exist.
- P1: 3 — Sales and Reports are non-functional placeholders; the No Access page is unreadable; Admins are shown a System Settings link that only Superadmins may open.
- P2: 7 — footer mojibake, wrong browser title, Delete/deactivate terminology, native `window.confirm`, Price History dialog accessibility, employee Actions column, dialog initial focus.
- P3: 1 — misleading empty-state copy on filtered lists.

Confirmed findings are visual or interaction defects. Missing screens are recorded separately as implementation gaps. Unresolved role and copy policy questions are listed as open questions, not defects.

## Follow-up tracking

Every actionable finding is tracked on GitHub. Seven issues were created for this review:

| Issue | Covers | Priority |
| --- | --- | --- |
| [#264](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/264) — Fix unreadable No Access page contrast | F-03 | P1 |
| [#265](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/265) — Align System Settings sidebar visibility with route access | F-04 | P1 |
| [#266](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/266) — Standardise soft-delete terminology and inactive-tab empty states | F-07, F-12 | P2 / P3 |
| [#267](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/267) — Replace native window.confirm with the shared confirmation dialog | F-08 | P2 |
| [#268](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/268) — Improve Price History dialog dismissal, focus, and save feedback | F-09 | P2 |
| [#269](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/269) — Fix footer copyright encoding and default page metadata | F-05, F-06 | P2 |
| [#270](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/270) — Fix empty Employee Actions column and auth dialog initial focus | F-10, F-11 | P2 |

The Audit Viewer finding stays on [#161](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/161) and the Sales/Reports finding stays on [#154](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/154)–[#159](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/159); neither was duplicated. #265 is blocked until the Admin access policy is confirmed. The full mapping is in [the tracking document](follow-up-issues/proposed-fixes.md).

## Evidence standard

Only real browser captures and source-code citations are used. No screenshot or annotation was fabricated, and no design mockup is presented as an application capture.
