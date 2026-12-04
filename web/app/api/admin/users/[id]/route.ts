import { NextResponse } from "next/server";
import { updateManagedUser } from "@/lib/user-management.mjs";
import { requireUserManager } from "@/lib/superadmin-route";

export async function PATCH(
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
    return NextResponse.json({ error: "Invalid user changes." }, { status: 400 });
  }

  const { id } = await params;
  const result = await updateManagedUser(
    authorization.admin, authorization.role, id, body, authorization.user.id
  );
  if (result.status === "invalid") {
    return NextResponse.json(
      {
        error:
          "Only valid name changes, block-status changes, or authorized role changes are allowed.",
      },
      { status: 400 }
    );
  }
  if (result.status === "forbidden") {
    return NextResponse.json(
      { error: "You are not allowed to manage that account." },
      { status: 403 }
    );
  }
  if (result.status === "protected") {
    return NextResponse.json(
      {
        error:
          "This change was blocked by Superadmin account protection. At least one eligible Superadmin must remain.",
      },
      { status: 409 }
    );
  }
  if (result.status === "ineligible") {
    return NextResponse.json(
      {
        error:
          "Only approved, active, unblocked accounts can be promoted or demoted.",
      },
      { status: 409 }
    );
  }
  if (result.status === "conflict") {
    return NextResponse.json(
      { error: "This account changed while you were editing it. Refresh the list." },
      { status: 409 }
    );
  }
  if (result.status === "not_found") {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (result.status === "unavailable") {
    console.error("Admin user update failed:", {
      code: "code" in result ? result.code : "user_update_failed",
    });
    return NextResponse.json(
      { error: "Unable to update the user. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ ok: true });
}
