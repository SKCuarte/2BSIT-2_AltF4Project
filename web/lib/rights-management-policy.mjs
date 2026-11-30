export function getRightsWritePolicyDecision(context) {
  if (typeof context !== "object" || context === null ||
      context.actorRole !== "Superadmin") {
    return { allowed: false, code: "superadmin_required" };
  }
  if (context.targetRole !== "User") {
    return { allowed: false, code: "user_target_required" };
  }
  return { allowed: true, code: "allowed" };
}
