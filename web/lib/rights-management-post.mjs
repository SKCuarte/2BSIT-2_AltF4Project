import { getRightsWritePolicyDecision } from "./rights-management-policy.mjs";
import {
  saveManagedUserRights,
  validateRightsSelection,
} from "./rights-management-write.mjs";

export function createRightsManagementPostHandler({
  getContext,
  getTarget,
  getActor,
  json = (body, init) => Response.json(body, init),
  saveRights = saveManagedUserRights,
}) {
  return async function handleRightsManagementPost(request, { params }) {
    const context = await getContext();
    if (context.status !== "ok") return context.response;

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "Invalid rights selection." }, { status: 400 });
    }
    const selection = validateRightsSelection(body);
    if (selection.status !== "ok") {
      return json({ error: "Invalid rights selection." }, { status: 400 });
    }

    const { id: targetId } = await params;
    const target = await getTarget(context.admin, context.roleName, targetId);
    if (target.status === "invalid") {
      return json({ error: "Invalid user ID." }, { status: 400 });
    }
    if (target.status === "not_found") {
      return json({ error: "User not found." }, { status: 404 });
    }
    if (target.status === "forbidden" || target.status === "protected") {
      return json(
        { error: "Rights can only be assigned to Admin or User accounts." },
        { status: 403 }
      );
    }
    if (target.status !== "ok") {
      console.error("Rights change target lookup failed:", {
        code: ("code" in target && target.code) || "target_lookup_failed",
      });
      return json({ error: "Unable to verify the target account." }, { status: 503 });
    }

    const targetStatusColumn = target.schema?.statusColumn;
    const targetPolicyContext = {
      actorRole: context.roleName,
      actorStatus: context.actorStatus,
      actorApprovalStatus: context.actorApprovalStatus,
      actorIsBlocked: context.actorIsBlocked,
      targetRole: target.role,
      targetStatus: targetStatusColumn
        ? target.account?.[targetStatusColumn]
        : undefined,
      targetApprovalStatus: target.account?.approval_status,
      targetIsBlocked: target.account?.is_blocked,
    };
    const policy = getRightsWritePolicyDecision(targetPolicyContext);
    if (!policy.allowed) {
      return json(
        {
          error: "Rights changes require an eligible actor and an eligible target account.",
          code: policy.code,
        },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }

    const actor = await getActor(context.admin, context.authUserId);
    if (actor.error || !actor.data) {
      console.error("Rights change actor lookup failed:", {
        code: actor.error?.code ?? "actor_not_found",
      });
      return json({ error: "Unable to verify the rights change actor." }, { status: 503 });
    }

    const result = await saveRights(
      context.admin,
      String(actor.data.id),
      targetId,
      selection.rightIds,
      targetPolicyContext
    );
    if (result.status === "forbidden") {
      return json(
        { error: "The actor or target account is not eligible to change rights.", code: result.code },
        { status: 403, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (result.status !== "ok") {
      console.error("Rights change transaction failed:", { code: result.code });
      return json({ error: "Unable to save permissions. Please try again." }, { status: 503 });
    }
    return json({ ok: true, changedCount: result.changedCount });
  };
}
