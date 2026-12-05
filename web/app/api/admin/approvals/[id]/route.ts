import { NextResponse } from "next/server";
import { dispatchRegistrationNotification } from "@/lib/approval-notifications.mjs";
import { decideUserApproval } from "@/lib/user-management.mjs";
import { requireUserManager } from "@/lib/superadmin-route";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authorization = await requireUserManager();
  if (!authorization.ok) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid approval decision." }, { status: 400 });
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("action" in body) ||
    (body.action !== "approve" && body.action !== "reject")
  ) {
    return NextResponse.json(
      { error: "Choose approve or reject for this registration." },
      { status: 400 }
    );
  }

  const { id } = await params;
  const result = await decideUserApproval(authorization.admin, id, body.action);
  if (result.status === "invalid") {
    return NextResponse.json({ error: "Invalid approval decision." }, { status: 400 });
  }
  if (result.status === "not_found") {
    return NextResponse.json(
      { error: "The active User role could not be found." },
      { status: 503 }
    );
  }
  if (result.status === "conflict") {
    return NextResponse.json(
      { error: "This registration is no longer pending. Refresh the list." },
      { status: 409 }
    );
  }
  if (result.status === "unavailable") {
    console.error("Registration decision failed:", {
      code: "code" in result ? result.code : "approval_unavailable",
      action: body.action,
      ...(((result as { diagnostics?: object }).diagnostics) ?? {}),
    });
    return NextResponse.json(
      { error: "Unable to update this registration. Please try again." },
      { status: 503 }
    );
  }

  if (!("eventId" in result) || typeof result.eventId !== "string") {
    console.error("Registration decision has no notification event:", {
      code: "registration_notification_event_missing",
    });
    return NextResponse.json({
      approvalStatus: (result as { approvalStatus?: string }).approvalStatus,
      wasBlocked: (result as { wasBlocked?: boolean }).wasBlocked,
      notificationStatus: "pending",
    });
  }

  const delivery = await dispatchRegistrationNotification(
    authorization.admin,
    result.eventId
  );
  if (delivery.status !== "sent") {
    console.error("Registration notification was not delivered:", {
      code: delivery.code,
    });
  }

  return NextResponse.json({
    approvalStatus: result.approvalStatus,
    wasBlocked: result.wasBlocked,
    notificationStatus: delivery.status,
  });
}
