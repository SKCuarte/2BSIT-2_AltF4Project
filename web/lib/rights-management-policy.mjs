export function getRightsWritePolicyDecision(context) {
  if (typeof context !== "object" || context === null ||
      context.actorRole !== "Superadmin") {
    return { allowed: false, code: "superadmin_required" };
  }
  if (!["Admin", "User"].includes(context.targetRole)) {
    return { allowed: false, code: "eligible_target_required" };
  }
  if (context.targetStatus !== "Active" ||
      context.targetApprovalStatus !== "Approved" ||
      context.targetIsBlocked !== false) {
    return { allowed: false, code: "eligible_target_required" };
  }
  return { allowed: true, code: "allowed" };
}
