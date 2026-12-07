# Department permissions

## Canonical rights in the repository

| Action | Existing right | Wireframe marker |
|---|---|---|
| Create | Add Department | [A] |
| Edit | Edit Department | [E] |
| Soft deactivate | Delete Department is a proposed mapping; confirm before implementation | [D] |
| View/list | No View right found | UNRESOLVED |
| Restore | No Restore right found | UNRESOLVED |

UNRESOLVED — Confirm the existing permission mapping with the project team before implementation.

The catalogue contains no View or Restore right. Do not create a new right, assume view access, or treat Delete permission as Restore permission. The UI keeps list structure usable while the authorization behavior is reviewed.

Controls appear only when the matching existing right is effective. Admin access is explicitly assigned. The current application rules grant Superadmin implicit catalogue rights; do not extend that rule to Admin. Restore is not rendered as an enabled action.

Regular Users see Active records only and do not see administrative status/stamp information. Admins see both statuses and latest stamps. List visibility authorization itself remains unresolved because there is no View right.

The sample Admin board assumes Add, Edit and Delete have been explicitly assigned to illustrate those controls; it does not prescribe role grants.
