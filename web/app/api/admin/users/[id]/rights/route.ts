import { NextResponse } from "next/server";
import { loadManagedUserRights } from "@/lib/rights-management.mjs";

import {
  saveManagedUserRights,
  validateRightsSelection,
} from "@/lib/rights-management-write.mjs";
import { requireUserManager } from "@/lib/superadmin-route";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authorization = await requireUserManager();
  if (!authorization.ok) {
    return NextResponse.json({ error: authorization.error }, { status: authorization.status });
  }

  const { id } = await params;
  const result = await loadManagedUserRights(authorization.admin, authorization.role, id);
  if (result.status === "invalid") {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }
  if (result.status === "not_found") {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (result.status === "forbidden" || result.status === "protected") {
    return NextResponse.json({ error: "You are not allowed to manage that account." }, { status: 403 });
  }
  if (result.status !== "ok" || !("modules" in result)) {
    console.error("Rights management query failed:", {
      code: ("code" in result && result.code) || "rights_query_failed",
    });
    return NextResponse.json({ error: "Unable to load permissions. Please try again." }, { status: 503 });
  }

  return NextResponse.json({ modules: result.modules }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authorization = await requireUserManager();
  if (!authorization.ok) {
    return NextResponse.json({ error: authorization.error }, { status: authorization.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid rights selection." }, { status: 400 });
  }
  const selection = validateRightsSelection(body);
  if (selection.status !== "ok") {
    return NextResponse.json({ error: "Invalid rights selection." }, { status: 400 });
  }

  const { id: targetId } = await params;
  const { data: actor, error: actorError } = await authorization.admin
    .from("app_user")
    .select("id")
    .eq("auth_user_id", authorization.user.id)
    .maybeSingle();
  if (actorError || !actor) {
    console.error("Rights change actor lookup failed:", {
      code: actorError?.code ?? "actor_not_found",
    });
    return NextResponse.json({ error: "Unable to verify the rights change actor." }, { status: 503 });
  }

  const result = await saveManagedUserRights(
    authorization.admin,
    authorization.role,
    String(actor.id),
    targetId,
    selection.rightIds,
    selection.moduleIds
  );

  if (result.status === "forbidden" || result.status === "protected") {
    return NextResponse.json({ error: "You are not allowed to manage that account." }, { status: 403 });
  }
  if (result.status === "invalid") {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }
  if (result.status === "not_found") {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (
    result.status !== "ok" ||
    !("changedCount" in result) ||
    typeof result.changedCount !== "number" ||
    !Number.isSafeInteger(result.changedCount) ||
    result.changedCount < 0
  ) {
    const errorCode =
      "code" in result && typeof result.code === "string"
        ? result.code
        : result.status;

    console.error("Rights change transaction failed:", {
      code: errorCode,
    });

    return NextResponse.json(
      { error: "Unable to save permissions. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({
    ok: true,
    changedCount: result.changedCount,
  });
}
