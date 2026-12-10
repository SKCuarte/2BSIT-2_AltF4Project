# Source Evidence Annotation

This file maps review findings to the implementation and reference sources. It is source-based evidence, not an annotated screenshot.

## Production application

- Human Resources module registration and route slug: repository file `web/lib/dashboard-policy.mjs`, lines 15–18. The registered module is Human Resources with slug `human-resources`.
- Module access gate: `web/app/dashboard/[module]/page.tsx`, lines 43–50. Unauthenticated or unauthorized access is redirected/blocked before module content is rendered.
- Shared fallback for modules other than Customer and Product: `web/app/dashboard/[module]/page.tsx`, lines 77–99. It renders effective permission labels and the message that module operations are not implemented.
- Production application inventory: `web/README.md`, lines 13–20, identifies Human Resources as a protected placeholder.
- HR API inventory: `web/app/api/` contains no HR, Department, Job, Employee, or Job History endpoint.
- Existing source test for the module placeholder: `web/lib/module-placeholder.test.mjs`. This file was inspected, not run.

## Data and rights references

- Department/Job/Employee schema, logical status, stamp metadata, separation date constraint, and Job History effective date: `db/migrations/001_hope_base_structure.sql`, lines 5–60.
- Sample Department, Job, Employee, and Job History data: `db/migrations/002_hope_sample_data.sql`.
- Canonical HR rights, including `JOBHISTORY_VIEW`: `db/seeds/030_rights_catalogue.sql`, lines 13–25.
- HR permission matrix marked as unavailable/not run in the current scope: `docs/testing/S1/S1-TST-04-Permission-Matrix.md`, lines 61–73 and 117.

## Design references

- Local S3-UIX-04 package: `/home/blck/Documents/Hope, Inc/Sprint_3/S3-UIX-04/`.
- Department list/forms/states: `mockups/department/`.
- Job list/forms/states: `mockups/job/`.
- Employee list/forms/profile/states: `mockups/employee/`.
- Timeline multiple-entry/empty/restricted/admin states: `mockups/job-timeline/`.
- Handoff: `documentation/developer-handoff.md`; validation: `documentation/field-validation.md`; visibility: `documentation/permissions-and-visibility.md`; responsive behavior: `documentation/responsive-layout.md`; static control behavior: `documentation/screen-behavior.md`.
- S3-UIX-01, S3-UIX-02, and S3-UIX-03 repository packages are referenced in the full report. Their corresponding GitHub issues are open, and approval is not confirmed.
- No applicable Hope ERP Student Guide was found in the repository or reviewed Sprint 3 reference folders. The nearby “HANDSON-ACT-STUDENT-VERSION” PDF covers a JavaScript registration lesson and does not contain ERP HR rules.

## Finding map

| Finding | Production source basis | Reference basis |
| --- | --- | --- |
| S3-UIX-05-001 Department and Job absent | Shared fallback at `page.tsx:77–99`; no HR API route | S3-UIX-04 Department/Job mockups and developer handoff |
| S3-UIX-05-002 Employee list/forms absent | Shared fallback at `page.tsx:77–99`; no Employee route/API | S3-UIX-04 Employee mockups and field-validation notes |
| S3-UIX-05-003 Profile/timeline absent | Shared fallback at `page.tsx:77–99`; no profile/timeline route/API | S3-UIX-04 profile/timeline mockups; S3-UIX-03 effective-date and visibility notes |

