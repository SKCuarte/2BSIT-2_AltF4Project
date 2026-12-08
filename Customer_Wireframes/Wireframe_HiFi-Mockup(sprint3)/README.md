# S3-UIX-04 — High-Fidelity Mockups and Developer Handoff

## Purpose

This local package contains editable HTML and CSS design references for Sprint 3 Department, Job, Employee, Employee Profile, and Job Timeline screens. It is a static design prototype, not production functionality. It does not connect to a backend, persist records, authenticate users, or enforce permissions.

## Design references

The screens follow the structure and access annotations in the local S3-UIX-01 Department/Job package, S3-UIX-02 Employee/Profile package, and S3-UIX-03 Job Timeline package. Existing Hope, Inc. tokens and components were reviewed in `Design System and visual foundation for the Hope, Inc/style.css`; schema and rights were checked in `db/migrations/001_hope_base_structure.sql`, `db/migrations/002_hope_sample_data.sql`, and `db/seeds/030_rights_catalogue.sql`.

The S3-UIX-01, S3-UIX-02, and S3-UIX-03 issue records currently show **In review**. Their local artifacts are present and are used here as the design baseline requested for S3-UIX-04; formal upstream approval is not confirmed. The Student Guide itself is not checked into the repository, so the package follows the relevant Active/Inactive and visibility requirements restated in the prior Sprint 3 issue descriptions and wireframe notes.

## Open the mockups

Open `mockups/index.html` directly in a browser. No package installation or local server is required. The module HTML files and stylesheets are editable. No JavaScript is used because this deliverable demonstrates static states and local-page navigation only.

## Directory structure

```text
S3-UIX-04/
├── README.md
├── mockups/
│   ├── index.html
│   ├── department/
│   ├── job/
│   ├── employee/
│   ├── job-timeline/
│   └── shared/components.css
├── screenshots/
│   ├── department/
│   ├── job/
│   ├── employee/
│   └── job-timeline/
├── documentation/
│   ├── developer-handoff.md
│   ├── screen-behavior.md
│   ├── field-validation.md
│   ├── responsive-layout.md
│   └── permissions-and-visibility.md
└── exports/S3-UIX-04-Hi-Fi-Mockups.pdf
```

## Included screens and states

- Department: active-only User and Admin list examples, create/edit, inactive record visibility, empty/no-match, validation, success, deactivation confirmation, unresolved Restore.
- Job: active-only User and Admin list examples, create/edit, inactive record visibility, empty/no-match, validation, success, deactivation confirmation, unresolved Restore.
- Employee: active list, authorized inactive example, create/edit, profile, restricted profile/history, empty/no-match, required/date validation, success, deactivation confirmation.
- Job Timeline: multiple entries, empty, restricted without `JOBHISTORY_VIEW`, authorized administrative inactive-row example.
- Responsive: desktop, tablet, and mobile screenshots for key list, form, profile, and timeline patterns.

## Design conventions

The mockups use Hope, Inc.'s teal accent, dark HR sidebar, Avenir Next/Segoe UI font stack, semantic status colors, and shared tokens for surfaces, text, controls, spacing, radii, and focus. All module styles import `mockups/shared/components.css`. At narrow widths, lists become labelled row cards and forms/profile sections stack.

Only existing rights from `db/seeds/030_rights_catalogue.sql` are referenced. Department/Job/Employee View and Restore mappings remain unresolved. Delete-to-soft-deactivation is labeled as a proposed mapping. `sep_date` and Employee status are presented separately. Job History detail requires `JOBHISTORY_VIEW`; salary is not displayed.

## Exports and documentation

- PNG captures: `screenshots/` (viewport dimensions and file index in `screenshots/README.md`)
- Consolidated design review PDF: `exports/S3-UIX-04-Hi-Fi-Mockups.pdf`
- Full implementation and policy notes: `documentation/developer-handoff.md`

See the supporting screen behavior, field validation, responsive layout, and permissions documents in `documentation/`. All deliverables remain local in the required output directory. No Figma file or integration is used.
