# Audit Viewer

**Access:** Separate Administration screen for eligible Superadmins only. Admin and Regular User states show no records, filter fields, or audit metadata. The screen is not inside the ordinary Reports list and uses no invented audit permission.

**Eligibility:** Existing role/account rules support checking an active Superadmin role, approved account, Active account status, and unblocked state. Handling of blocked, inactive, Pending, or inactive-role Superadmin accounts remains unresolved.

**Schema status:** No DB Admin confirmation of the full Development audit viewer schema, display allowlist, or filters was found. The Task 7 approval package (docs/Task-7-Rights-Management-Approval.md) records partial confirmation of audit identity generation and treats audit_id as the canonical primary key, but states that required audit payload columns and complete insertion behavior still need DB Admin review. Base migration 001 excludes audit objects; the CI schema and HopeDB_audit.sql.txt are candidate references only. Open task #143 requires Development-schema confirmation and remains open.

**Presentation state:** The Audit Log table does not present candidate database fields as column headings. It uses a single generic heading, "Audit record fields", with the placeholder "Awaiting DB Admin confirmation" and a "PROVISIONAL — REQUIRES DB ADMIN CONFIRMATION" status. Candidate field names are retained only in the handoff documentation as unapproved internal references for traceability.

**Filters:** Proposed filters remain disabled and are labeled candidate. The panel states that the filter design, field names, allowed values, and query behavior remain pending DB Admin confirmation. No audit record values are loaded or fabricated.

**Sensitive values:** Raw before/after JSON (candidate old_values and new_values) is not expanded or shown. Credentials, password hashes, tokens, API keys, secret keys, recovery tokens, and other unsafe data must be excluded using an approved field-level allowlist. Masking a whole JSON object is not assumed sufficient.

**Behavior:** Read-only screen with no edit, delete, restore, print, or export action. Replace the generic table placeholder only after Issue #143 confirms the Development audit schema and supported fields. Date/time zone, filters, ordering, tie-break, pagination, details view, and redaction behavior remain unapproved until DB Admin review.
