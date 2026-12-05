export function getRightsWritePolicyDecision(context) {
  if (
    typeof context !== "object" ||
    context === null ||
    typeof context.actorRole !== "string" ||
    typeof context.targetRole !== "string"
  ) {
    return { allowed: false, code: "invalid_policy_context" };
  }

  if (
    (context.actorRole === "Admin" && context.targetRole === "User") ||
    (context.actorRole === "Superadmin" && ["User", "Admin"].includes(context.targetRole))
  ) {
    return { allowed: true };
  }
  return { allowed: false, code: "forbidden" };
}