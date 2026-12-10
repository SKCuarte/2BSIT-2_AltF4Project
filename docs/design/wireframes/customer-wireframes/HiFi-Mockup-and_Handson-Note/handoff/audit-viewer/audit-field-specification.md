# Audit Field and Filter Specification

## Approval status

No DB Admin-approved audit viewer schema or safe display allowlist was found in the repository or the reviewed Sprint 4 task records. Open task #143 requires confirmation of the Development audit schema, actor field, timestamp field, actions, and permissions. It has no approval comment.

A separate Task 7 approval package (docs/Task-7-Rights-Management-Approval.md) records partial DB Admin confirmation of audit identity generation: audit_log.audit_id is the canonical primary key, and both identity columns are omitted from inserts. The same document states that required audit payload columns and complete insertion behavior still need DB Admin review. That partial identity confirmation does not approve any viewer column, filter, or display contract.

The canonical migration chain does not create the audit_log table. Migration 001 excludes it; later feature migrations check that audit objects already exist. The CI schema in db/verification/ci_professor_schema.sql and the legacy HopeDB_audit.sql.txt are candidates only. The CI schema and legacy SQL are not interchangeable approval sources.

**UI presentation:** The prototype does not render the candidate fields below as table headings. It uses a single generic "Audit record fields" placeholder with "Awaiting DB Admin confirmation" and a provisional-status annotation. The candidate names are retained here only for internal traceability and must not be treated as approved columns. Replace the placeholder only after Issue #143 confirms the Development audit schema and its supported fields.

## Candidate fields — not approved for display

The following declarations appear in the CI fixture. Every row remains REQUIRES DB ADMIN CONFIRMATION and is an internal reference, not an approved UI column.

| Candidate label | Candidate field | CI fixture type / declaration | Intended use in wireframe | Approval state |
| --- | --- | --- | --- | --- |
| Audit ID | audit_id | BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY | Candidate record identifier and stable ordering key | Requires DB Admin confirmation |
| Affected Table | table_name | VARCHAR(30) NOT NULL | Candidate entity/table column and filter | Requires DB Admin confirmation |
| Action | action | VARCHAR(7), check ADD / EDIT / DELETE / RESTORE | Candidate action column and filter | Requires DB Admin confirmation |
| Record Key | record_key | VARCHAR(60), nullable | Candidate identifier column and filter | Requires DB Admin confirmation |
| Previous Values | old_values | JSONB, nullable | Not rendered; potential details only after safe field allowlist | Requires DB Admin confirmation |
| Updated Values | new_values | JSONB, nullable | Not rendered; potential details only after safe field allowlist | Requires DB Admin confirmation |
| Actor | action_by | VARCHAR(50) NOT NULL | Candidate actor column and filter | Requires DB Admin confirmation |
| Action Time | action_at | TIMESTAMPTZ NOT NULL DEFAULT now() | Candidate timestamp column and date filter | Requires DB Admin confirmation |

Legacy SQL has a similar field set but is built around legacy names and an older table model. Base migration 001 excludes audit objects. Do not select a schema version until the DB Admin confirms the Development schema and approved viewer contract.

## Candidate filters — not approved

The wireframe keeps every proposed filter disabled and does not present any of them as an approved control.

| Label | Candidate source | Proposed input | Status and open behavior |
| --- | --- | --- | --- |
| Start Date | action_at | Date | Requires confirmation; inclusive boundary and timezone are not approved |
| End Date | action_at | Date | Requires confirmation; inclusive boundary and timezone are not approved |
| Affected Table | table_name | Select | Requires confirmation; allowed table values and query semantics are unknown |
| Action Type | action | Select | Requires confirmation; exact stored action values must be verified |
| Actor | action_by | Text | Requires confirmation; actor identity meaning and matching behavior are unknown |
| Record Key | record_key | Text | Candidate only from user-provided schema reference; not specified by open task #143 as a filter |

Open task #143 proposes date range, table/entity, action, and actor filters. Because the task requires prior schema confirmation and remains open, the wireframe shows each as a disabled candidate and does not treat it as approved. Record-key filtering is an additional candidate from the user’s task description and is also unapproved.

## Safe display and restricted behavior

- The prototype shows no audit records, no example values, and no candidate field headings.
- old_values and new_values are never expanded as raw JSON.
- The detail placeholder states that values remain withheld until a DB Admin approves a field-level allowlist and redaction behavior.
- Exclude credentials, password hashes, authentication/session/recovery tokens, API keys, secret keys, and other unsafe values from all results and details.
- Do not assume that hiding or masking an entire JSON object is sufficient. Confirm safe fields and redact unsafe keys before rendering.
- No edit, delete, restore, print, or export controls are present.
- Admin and Regular User restricted states do not show audit filters, fields, or metadata.
- An ineligible Superadmin state shows no audit data. Exact blocked, inactive, Pending, and role-status behavior remains unresolved.

## Candidate ordering and pagination

Open task #143 asks for newest-first ordering and a stable verified identifier. These are not approved until the Development field contract is confirmed. Timestamp timezone, ties, pagination, page-size constraints, and whether details can be expanded remain unresolved.