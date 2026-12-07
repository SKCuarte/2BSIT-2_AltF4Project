# Department Management — S3-UIX-01

Reviewer-ready, editable SVG wireframes and a PDF package for the Sprint 3 Department module. The screens follow Hope, Inc.'s existing Avenir/Segoe UI font stack, teal accent, dark Human Resources sidebar, semantic status colors, and established table/form styles.

## Package map

- wireframes/department-management.pdf — ordered screen package.
- wireframes/svg/ — editable SVG source, one screen per state.
- wireframes/png/ — rendered screen previews.
- wireframes/contact-sheet.png — screen index.
- interaction-states.md — transitions, behavior and open questions.
- permissions.md — rights mapping and visible unresolved annotations.
- figma-status.md — Figma file and import status.

## How to review

Open the module PDF in order or use the contact sheet and numbered state names. Department is first in the parent package, then Job. Annotations marked UNRESOLVED need project confirmation before implementation. Status values are exactly Active and Inactive. Disabled controls communicate gated/unavailable actions, not an implied permission.

## State index

| # | State file | State |
|---|---|---|
| 01 | 01-active-list-user | Active list · regular User |
| 02 | 02-admin-list | All statuses · Admin (explicit rights) |
| 03 | 03-search-results | Search results |
| 04 | 04-empty-list | Empty state |
| 05 | 05-no-search-results | No matching results |
| 06 | 06-create-form | Create form |
| 07 | 07-required-validation | Required field validation |
| 08 | 08-invalid-input | Invalid input feedback |
| 09 | 09-create-success | Create success feedback |
| 10 | 10-edit-form | Pre-populated edit form |
| 11 | 11-edit-success | Edit success feedback |
| 12 | 12-deactivate-confirm | Deactivate confirmation |
| 13 | 13-inactive-state | Resulting Inactive state |
| 14 | 14-restore-gated | Restore action gated |
| 15 | 15-restore-confirm | Restore confirmation concept |
| 16 | 16-restored-success | Restored Active result concept |
| 17 | 17-permission-restricted | Permission restricted |
| 18 | 18-responsive | Responsive narrow layout |
| 19 | 19-superadmin-list | Superadmin list · inherited catalogue rights |

## Representative sample data

These repository sample records and stamps are examples, not new transactions.

| ID | Name / title | Status | Latest action stamp |
|---|---|---|---|
| D-001 | Engineering | Active | CREATED system 2026-01-01 9:00 AM |
| D-002 | Sales | Active | CREATED system 2026-01-01 9:00 AM |
| D-003 | Human Resources | Active | CREATED system 2026-01-01 9:00 AM |
| D-004 | Finance | Inactive | DELETED user2 2026-10-13 1:01 PM |

## Review decisions needed

1. Confirm whether the existing Delete Department right maps to soft deactivation.
2. Confirm who can view/list records; no Department View right exists in the canonical catalogue.
3. Define an authorized Restore mapping; Delete does not imply Restore.
4. Confirm whether name/title should remain optional; the current database schema permits NULL.
5. Confirm the stamp action format for restoration.

