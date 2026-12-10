# S3-UIX-05 — Usability Review of Built Screens

**Project:** Hope, Inc. ERP System  
**Issue:** [#167 — Usability review of built screens](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/167)  
**Review date:** 2026-12-08  
**Source snapshot:** local branch `task/S3-UIX-04]-HiFi_Mockoff`, commit `72d82fd`  
**Review type:** Read-only implementation-gap review

## A. Review summary

This review covered Department Management, Job Management, Employee Management, Employee Profile, and Job Timeline. Source inspection confirms that the Next.js application has no implemented Sprint 3 HR screens or HR data endpoints. The Human Resources route renders a protected module placeholder that lists effective permission labels and says that module operations are not implemented.

Three High-severity implementation gaps are documented below. They are not visual defects: there is no rendered HR implementation to compare or inspect. No confirmed visual usability defects were found. Browser behavior, responsive rendering, form validation, feedback, status visibility, timeline ordering, and salary/job-history access could not be verified in the application.

The local S3-UIX-04 package contains the high-fidelity HTML/CSS mockups, handoff notes, and design screenshots. The package is static, and formal design approval is not evidenced: GitHub issues #163–#166 remain open. The expected consolidated S3-UIX-04 PDF is also absent from its exports folder. The HTML, CSS, notes, and PNG references were available for source review.

## B. Review methodology

The review used source evidence from the application and reference packages:

- Inspected the Next.js dashboard route, Human Resources module mapping, API route inventory, and application README.
- Consulted the S3-UIX-01 Department/Job wireframes and permission notes; S3-UIX-02 Employee/Profile wireframes; S3-UIX-03 timeline package; and the local S3-UIX-04 mockups and handoff documents.
- Checked the design-system README and token stylesheet, the S1 UI preview, the legacy high-fidelity preview, database migrations 001 and 002, the canonical rights catalogue, User Management design notes, and S1-TST-04 permission matrix.
- Read GitHub issues #146–#153 and #163–#167 to check implementation coverage, source status, unresolved policy questions, and duplicate follow-up work. GitHub was accessed read-only.

The code path is reproducible from source, but the application was not run. Firefox is installed, but no local Next.js server was running and no authorized test session was available. The HR screens themselves are absent. Desktop, tablet, and mobile behavior were therefore not visually inspected. No application screenshots or visual annotations were fabricated.

No forms were submitted, business records were read or changed through the application, destructive actions were attempted, or tests were run. The review did not modify the repository or the application.

No applicable Hope ERP Student Guide was found in the repository, reviewed Sprint 3 reference folders, or nearby Documents. A nearby four-page student-version PDF covers a JavaScript registration exercise and contains no Hope ERP or HR guidance. Relevant rules are therefore taken from the Sprint 3 issue descriptions and local handoff notes, with that limitation retained below.

### Reference validation

| Reference | Available material | Status and review effect |
| --- | --- | --- |
| S3-UIX-01 — Department and Job | Repository wireframes, states, and permissions notes | Available as design input. Issue #163 is open; formal approval is not confirmed. |
| S3-UIX-02 — Employee and Profile | Repository wireframes, screen exports, and permissions notes | Available as design input. The Employee README says the wireframes are ready for review and the native design is incomplete. Issue #164 is open; formal approval is not confirmed. |
| S3-UIX-03 — Job Timeline | Repository HTML, screenshots, PDF, and visibility notes | Available as design input. Issue #165 is open; formal approval is not confirmed. |
| S3-UIX-04 — High-fidelity and handoff | Local package at `/home/blck/Documents/Hope, Inc/Sprint_3/S3-UIX-04/`; editable HTML/CSS, PNGs, and five handoff documents | Files are available. The package describes itself as a static design prototype. Issue #166 is open; formal approval is not confirmed. Its README names an exports PDF that is not present. Visual comparison against an approved baseline cannot be claimed. |
| Legacy S1 UI preview | `docs/design/prototypes/s1-uix-03/` and `docs/design/mockups/s1-uix-04/` | Inspected but not used as a substitute for S3 designs or production implementation. The README calls the UI preview a sample-data/browser-storage demonstration. Its HR table uses illustrative Position/Department/On leave data that does not match the Sprint 3 schema and wireframes. |
| Student Guide | No applicable Hope ERP guide located. The nearby “HANDSON-ACT-STUDENT-VERSION” PDF covers a JavaScript registration lesson, not this ERP. | Direct verification of guide-specific behavior was not possible. |

Relevant local S3-UIX-04 references include its README, `documentation/developer-handoff.md`, `documentation/field-validation.md`, `documentation/permissions-and-visibility.md`, `documentation/responsive-layout.md`, and `documentation/screen-behavior.md`. The module mockups are under `mockups/department/`, `mockups/job/`, `mockups/employee/`, and `mockups/job-timeline/`.

## C. Screen coverage

| Module and screens | Implementation evidence | Review status |
| --- | --- | --- |
| Department list, create/edit, search/filter, status/actions, empty/no-result, validation, confirmation | The HR route uses the shared placeholder; no Department component or HR API route exists in `web/app`. | Not implemented; High gap S3-UIX-05-001. No rendered or responsive review. |
| Job list, create/edit, search/filter, status/actions, empty/no-result, validation, confirmation | Same HR placeholder; no Job component or HR API route exists. | Not implemented; High gap S3-UIX-05-001. No rendered or responsive review. |
| Employee list, create/edit, search/filter, dates, status, separation date, feedback and empty states | Same HR placeholder; no Employee component or HR API route exists. | Not implemented; High gap S3-UIX-05-002. No rendered or form review. |
| Employee Profile and profile actions | No Employee profile route or component exists in the application source. | Not implemented; High gap S3-UIX-05-003. No rendered or responsive review. |
| Job Timeline, multiple-entry, empty, restricted, inactive history | No Job Timeline component or HR data endpoint exists. | Not implemented; High gap S3-UIX-05-003. Effective-date behavior and access were not runtime verified. |

The reference states exist in the S3-UIX-04 package, but they are design prototypes and do not establish that the corresponding application screens exist.

## D. Findings summary

### Confirmed implementation gaps

| Severity | Count | Finding IDs |
| --- | ---: | --- |
| Critical | 0 | — |
| High | 3 | S3-UIX-05-001, S3-UIX-05-002, S3-UIX-05-003 |
| Medium | 0 | — |
| Low | 0 | — |
| Informational | 0 | — |

These three High findings describe unavailable core workflows. They are implementation gaps, not confirmed visual defects.

### Separate policy and requirements blockers

Five blocker groups are recorded in Section G. They are unresolved policy or requirements questions and are not included in the confirmed defect counts.

### Unverified security concern

One unverified concern is recorded in Section H. No HR data exposure was observed; HR read authorization cannot be evaluated until the data screens and endpoints exist.

## E. Detailed findings

### S3-UIX-05-001

**Screen or module:** Department Management and Job Management  
**Severity:** High — implementation gap

**Observation:** The Human Resources module is registered at `web/lib/dashboard-policy.mjs:15–18`. In `web/app/dashboard/[module]/page.tsx:77–99`, routes other than Customer and Product render a shared placeholder. It lists effective permission labels and explicitly states that module operations and reports are not implemented. The application README also identifies Human Resources as a protected placeholder (`web/README.md:13–20`). No Department or Job screen component or HR API route exists in the application source.

**Expected behavior:** Provide the Department and Job list and create/edit flows described in S3-UIX-04, including the represented search, Active/Inactive states, form feedback, and confirmation states. Apply existing rights and visibility rules after the unresolved View, deactivation, and Restore mappings have been decided. The local references are `S3-UIX-04/mockups/department/`, `S3-UIX-04/mockups/job/`, and the developer handoff.

**Actual behavior:** A user with effective Human Resources module access reaches the shared placeholder instead of Department or Job screens. Lists, forms, filters, status actions, and feedback states are absent. This is established by source inspection; the route was not executed in a browser.

**Reproduction steps:**

1. Sign in to a development account that already has effective Human Resources module access.
2. Open the Human Resources dashboard tile or navigate to `/dashboard/human-resources`.
3. The route source resolves the Human Resources module, passes the module permission check, then renders the shared placeholder branch.
4. Confirm that no Department or Job list or management controls are rendered by that branch.

These are code-path reproduction steps; browser execution was not available in this review.

**Evidence:** `web/lib/dashboard-policy.mjs:15–18`; `web/app/dashboard/[module]/page.tsx:43–46, 77–99`; `web/README.md:13–20`; application API inventory contains no HR endpoint. Design basis: local S3-UIX-04 Department and Job mockups and developer handoff.

**Recommended fix:** Complete the existing Department and Job implementation work in [S3-DEV-01 #146](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/146) and [S3-DEV-02 #147](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/147) after resolving the listed policy and field-contract blockers. Then repeat the browser and responsive review against an approved design baseline.

### S3-UIX-05-002

**Screen or module:** Employee Management — list and create/edit forms  
**Severity:** High — implementation gap

**Observation:** The same Human Resources placeholder is rendered for the module. No Employee list, form component, route, or API endpoint exists in the application source.

**Expected behavior:** Provide the Employee list and forms in the S3-UIX-04 Employee references. Present hire date, birth date, and separation date with distinct labels; keep separation date separate from the Employee Active/Inactive status. Validate date ordering according to the approved field contract. Keep salary and job-history details out of the list. Expected list and form implementation work is already described by [S3-DEV-03 #148](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/148), [S3-DEV-04 #149](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/149), and [S3-DEV-05 #150](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/150).

**Actual behavior:** Users cannot reach an Employee list or submit an Employee form in the application. Search, filtering, date controls, separation-date validation, Active/Inactive display, empty/error states, and success feedback are not implemented in the inspected application.

**Reproduction steps:**

1. Sign in to a development account that already has effective Human Resources module access.
2. Open `/dashboard/human-resources`.
3. Inspect the Employee module path in the application source: the route renders the same placeholder branch; no Employee component or Employee API route exists.
4. No safe form interaction is possible because no Employee form is implemented.

**Evidence:** `web/app/dashboard/[module]/page.tsx:77–99`; `web/README.md:13–20`; `db/migrations/001_hope_base_structure.sql:27–42` for the distinction between `sep_date` and `status`; S3-UIX-04 Employee mockups and field-validation notes.

**Recommended fix:** Complete the existing Employee list, form, and separation-date work in #148–#150 after agreeing the conflicting required-field and separation-date task rules in Section G. Keep business data unchanged during subsequent validation.

### S3-UIX-05-003

**Screen or module:** Employee Profile and Job Timeline  
**Severity:** High — implementation gap

**Observation:** No Employee profile route, profile component, Job Timeline component, or HR data endpoint exists in the application source. The Human Resources route falls through to the same placeholder as the other unimplemented modules.

**Expected behavior:** Provide the Employee Profile and timeline represented by the S3-UIX-04 profile and timeline mockups. The handoff specifies timeline entries ordered newest first by `JOBHISTORY.effective_date`; `stamp` is latest-action metadata and must not be used as the timeline date. The restricted state must contain no job-history or salary values unless the effective `JOBHISTORY_VIEW` right is present. Authorized inactive-history visibility must follow the approved policy.

**Actual behavior:** There is no profile or timeline to inspect. Effective-date ordering, multiple-entry presentation, empty state, restricted state, inactive-history visibility, salary privacy, and tablet/mobile readability are not implemented or runtime verified.

**Reproduction steps:**

1. Sign in to a development account that already has effective Human Resources module access.
2. Open `/dashboard/human-resources`.
3. Follow the profile and Job History source inventory: no such application route or component exists; the HR module falls through to the placeholder at `web/app/dashboard/[module]/page.tsx:77–99`.
4. The timeline cannot be exercised without an implementation and safe test data.

**Evidence:** `web/app/dashboard/[module]/page.tsx:77–99`; `web/app/api/` contains no HR, Employee, or Job History endpoints; `db/migrations/001_hope_base_structure.sql:44–60` defines `effective_date` and `stamp`; S3-UIX-04 profile/timeline mockups and handoff. The timeline implementation is already tracked by [S3-DEV-07 #152](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/152), with server-side access requirements tracked by [S3-DEV-08 #153](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/153).

**Recommended fix:** Complete #152 and #153, applying `JOBHISTORY_VIEW` before any history or salary data is loaded or returned. Use `effective_date` for timeline chronology. Resolve the same-date ordering question before relying on a deterministic tie-break.

## F. Screenshot and annotation references

No review screenshots were captured. The application has no rendered HR screen to capture, and the local S3-UIX-04 PNGs are design references rather than evidence of actual application behavior. The screenshot directories contain explanatory README files only.

The source-based annotation is in `annotations/implementation-inventory.md`. It maps the HR route, fallback component, API inventory, and reference locations to the three findings. This evidence supports the implementation gaps but cannot establish visual appearance or responsive behavior.

## G. Policy and requirements blockers

These blockers are separate from confirmed implementation findings. No permission code or policy exception is proposed.

### S3-UIX-05-PB-01 — Department and Job read/restore/deactivation mapping

The canonical catalogue has Department Add/Edit/Delete and Job Add/Edit/Delete rights, but no Department View, Job View, or Restore rights. S3-UIX-01 and S3-UIX-04 mark read/list and Restore mappings as unresolved; the developer issues #146 and #147 describe restore behavior but do not settle its authorization. The handoff also labels Delete-to-soft-deactivation as a proposed mapping. Confirm the list/read policy, whether existing Delete rights authorize logical deactivation, and the authorized Restore rule before implementing these controls.

### S3-UIX-05-PB-02 — Employee list/profile read and Restore mapping

The catalogue has no Employee View or Restore right. The S3-UIX-02 README and S3-UIX-04 handoff mark Employee list/profile read policy unresolved. Issue #148 also requires list/read authorization to be confirmed. Confirm how Employee data may be read and who may restore an inactive employee. Do not infer read access from Add/Edit/Delete or restore access from a role label.

### S3-UIX-05-PB-03 — Conflicting required-field and form-scope rules

The S3-UIX-04 field-validation notes follow the nullable schema and mark Department name, Job title, Employee first/last names, and gender as optional. Open developer issues #146, #147, and #149 mark several of these fields required. S3-UIX-04 includes separation-date presentation in its Employee form design, while #149 says separation date is outside that form task and #150 handles it separately. Confirm the accepted field contract and which Employee form owns separation-date editing before evaluating form validation.

### S3-UIX-05-PB-04 — Restore authorization conflict

The S3-UIX-04 permissions notes say no Restore right exists and Restore must remain unavailable until authorization is defined. Open issue #150 proposes using `EMPLOYEE_DELETE` for both deactivation and restore. Confirm whether this is an approved exception and document the rule consistently before enabling Restore. Apply the same decision process to Department and Job.

### S3-UIX-05-PB-05 — Timeline tie-break and exact search semantics

S3-UIX-03 and S3-UIX-04 specify newest-first ordering by `effective_date`, but the schema and notes do not define a tie-break when entries share that date. The Employee wireframe notes also say exact search matching behavior is unspecified because the Student Guide is unavailable. Confirm a stable tie-break if needed and the expected Employee search matching before implementation. These ambiguities do not justify substituting `stamp` for `effective_date`.

### Reference and approval limitation

S3-UIX-04 design files and handoff notes are present locally, but issues #163–#166 remain open and no approval record was found. The local S3-UIX-04 PDF named in its README is missing, while the source HTML/CSS and screenshot set are available. No applicable Hope ERP Student Guide was found in the reviewed locations; the nearby student-version PDF is unrelated JavaScript coursework. Obtain formal design/policy approval and the source guide or an authoritative requirements confirmation before treating the mockups as approved requirements.

## H. Unverified security concerns

No HR API or data-reading implementation was found in `web/app/api/`, and the shared HR placeholder displays permission labels rather than employee, salary, or job-history data. No unauthorized HR data exposure was observed.

Server-side authorization for future HR reads cannot be verified because the corresponding pages and endpoints do not exist. In particular, this review cannot establish that `JOBHISTORY_VIEW` is checked before salary or history data is read, server-rendered, or returned. This is an unverified security concern, not a confirmed vulnerability. Existing [S3-DEV-08 #153](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/153) tracks the required authorization work.

## I. Recommended fixes

1. Resolve the View, Restore, soft-deactivation, required-field, and Employee form-scope blockers in Section G without adding rights by assumption.
2. Confirm formal approval of the S3-UIX-04 baseline and the applicable Student Guide rules.
3. Complete the already-open Department/Job and Employee/Profile implementation issues #146–#153.
4. Enforce `JOBHISTORY_VIEW` in server-side data paths before returning job-history or salary details. Use `effective_date`, not `stamp`, for timeline ordering.
5. After implementation, repeat the review in a safe development environment at desktop, tablet, and mobile sizes. Exercise existing empty/error/confirmation states and validation without touching real business records.

## J. Follow-up issues

No new issue proposal is recommended. A read-only duplicate check found open implementation issues that already cover the confirmed gaps:

- Department list and CRUD — [#146](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/146), corresponding to finding S3-UIX-05-001.
- Job list and CRUD — [#147](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/147), corresponding to finding S3-UIX-05-001.
- Employee list — [#148](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/148), create/edit — [#149](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/149), and separation date/status — [#150](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/150), corresponding to finding S3-UIX-05-002.
- Job-history operations — [#151](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/151), profile/timeline — [#152](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/152), and `JOBHISTORY_VIEW` protection — [#153](https://github.com/SKCuarte/2BSIT-2_AltF4Project/issues/153), corresponding to finding S3-UIX-05-003.

The local proposal file is `follow-up-issues/proposed-fixes.md`. No GitHub issue was created, edited, or updated.

## K. Overall assessment

The review confirms that none of the five requested HR screen areas is implemented in the inspected application snapshot. The implementation exposes a permission-gated Human Resources module placeholder only. The three implementation gaps prevent the requested core workflows, but the absence of screens also means visual quality, responsive behavior, form feedback, and protected-data behavior cannot receive a runtime assessment.

S3-UIX-04 provides a usable local design and handoff package, but formal approval and several policy/field decisions remain unresolved. The appropriate next step is to close those requirements gaps and complete the existing developer issues, then repeat this review against rendered screens. This review does not claim that the HR screens passed usability, visual, responsive, or security verification.

## Review quality checklist

- [x] Department and Job implementation locations checked.
- [x] Employee list/form, Profile, and Job Timeline implementation locations checked.
- [x] S3-UIX-01 through S3-UIX-04 local references and handoff availability checked.
- [x] Database schema/sample, rights catalogue, User Management design notes, and S1 permission matrix consulted.
- [x] Student Guide and S3-UIX-04 formal approval limitations documented.
- [x] Confirmed findings have evidence, reproduction steps, severity, and recommended fixes.
- [x] Policy blockers and unverified security concerns are separate from findings.
- [x] Existing open implementation issues checked before proposing follow-up work.
- [x] No records changed, no app fixes made, and no tests run.
- [ ] Browser, responsive, form, and runtime access checks: not performed because the HR implementation is absent and no app session was available.
- [ ] Visual screenshots: none captured because there is no rendered HR screen.

