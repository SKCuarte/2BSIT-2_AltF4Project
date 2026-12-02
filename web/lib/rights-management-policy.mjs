export function getRightsWritePolicyDecision(context) {
  if (typeof context !== "object" || context === null ||
      !["Superadmin", "Admin"].includes(context.actorRole)) {
    return { allowed: false, code: "actor_role_not_allowed" };
  }
  if (context.actorStatus !== "Active" ||
      context.actorApprovalStatus !== "Approved" ||
      context.actorIsBlocked !== false) {
    return { allowed: false, code: "ineligible_actor" };
  }
  if (!["Superadmin", "Admin", "User"].includes(context.targetRole)) {
    return { allowed: false, code: "target_role_not_allowed" };
  }
  if (context.targetStatus !== "Active" ||
      context.targetApprovalStatus !== "Approved" ||
      context.targetIsBlocked !== false) {
    return { allowed: false, code: "ineligible_target" };
  }
  if (context.actorRole === "Admin" && context.targetRole !== "User") {
    return { allowed: false, code: "target_role_not_allowed" };
  }
  return { allowed: true, code: "allowed" };
}
