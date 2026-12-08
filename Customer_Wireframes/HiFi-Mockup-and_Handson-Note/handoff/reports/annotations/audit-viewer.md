# Audit Viewer

**Access:** Separate Administration screen for eligible Superadmins only. Admin and Regular User states show no records, filter fields, or audit metadata. The screen is not inside the ordinary Reports list and uses no invented audit permission.

**Eligibility:** Existing role/account rules support checking an active Superadmin role, approved account, Active account status, and unblocked state. Handling of blocked, inactive, Pending, or inactive-role Superadmin accounts remains unresolved.

**Schema status:** No DB Admin confirmation was found. Base migration 001 excludes audit objects; the CI schema and HopeDB_audit.sql.txt are candidate references only. Open task #143 requires Development-schema confirmation and remains open.

**Candidate fields and filters:** All column labels and filters in the screen are marked REQUIRES DB ADMIN CONFIRMATION. Inputs are disabled. No audit record values are loaded or fabricated.

**Sensitive values:** old_values and new_values JSON are not expanded or shown. Credentials, password hashes, tokens, API keys, secret keys, recovery tokens, and other unsafe data must be excluded using an approved field-level allowlist. Masking a whole JSON object is not assumed sufficient.

**Behavior:** Read-only screen with no edit, delete, restore, print, or export action. Date/time zone, filters, ordering, tie-break, pagination, details view, and redaction behavior remain unapproved until DB Admin review.
