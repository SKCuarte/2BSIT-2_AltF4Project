# S3-UIX-01 — Department and Job Management

Reviewer package for Issue #163, ordered by module. Each feature folder is self-contained and includes an ordered 19-page PDF, editable SVG sources, PNG previews, a contact sheet, interaction notes, rights annotations, and a reviewer README.

## Review order

1. [Department Management](Department_Management/README.md)
   - [Department PDF](Department_Management/wireframes/department-management.pdf)
   - [Department contact sheet](Department_Management/wireframes/contact-sheet.png)
2. [Job Management](Job_Management/README.md)
   - [Job PDF](Job_Management/wireframes/job-management.pdf)
   - [Job contact sheet](Job_Management/wireframes/contact-sheet.png)

## Shared design decisions

- Preserve the existing Hope, Inc. Human Resources navigation, dark sidebar, teal accents, typography stack, surfaces, and semantic colors.
- Regular Users see Active records only; status and latest-action stamp are hidden.
- Admins see both statuses and stamps when list access is available. Their rights are explicitly assigned.
- Superadmins inherit the existing catalogue rights. The Admin and Superadmin screens are separate to show the different authorization source.
- Only canonical Add, Edit, and Delete rights are annotated. View/list and Restore mappings remain explicitly unresolved.
- Deactivate is modeled as a status change to Inactive. Rows and related references remain stored.
- Forms enforce schema lengths and required Department/Job IDs, while marking names/titles optional because the schema allows NULL.

See each feature's permissions.md and interaction-states.md before implementation. Data rows and action stamps are representative repository sample data, not new transactions.

## Figma status

All 38 feature states have been captured into the [Figma file](https://www.figma.com/design/iNgdN1KqcAVP6Y2hNQsmr5), Department first and Job second. The connected Figma tools did not expose file-sharing controls or the repository team's member list, so repository-team access could not be verified. See each feature's figma-status.md.
