import { NextResponse } from "next/server";
import {
  dispatchRegistrationNotification,
  listRetryableRegistrationNotifications,
} from "@/lib/approval-notifications.mjs";
import { requireSuperadmin } from "@/lib/superadmin-route";

const EVENT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET() {
  const authorization = await requireSuperadmin();
  if (!authorization.ok) {
    return NextResponse.json(
      { error: authorization.error },
      { status: authorization.status }
    );
  }

  const result = await listRetryableRegistrationNotifications(authorization.admin);
  if (result.status !== "ok") {
    console.error("Registration notification list failed:", { code: result.code });
    return NextResponse.json(
      { error: "Unable to load registration notifications." },
      { status: 503 }
    );
  }

  return NextResponse.json({
    notifications: result.notifications.map((notification) => ({
      eventId: notification.event_id,
      appUserId: notification.app_user_id,
      eventType: notification.event_type,
      firstName: notification.first_name ?? "",
      email: notification.email,
      status: notification.status,
      attempts: notification.attempts,
      nextAttemptAt: notification.next_attempt_at,
      lastErrorCode: notification.last_error_code,
      canRetry: notification.can_retry,
    })),
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const authorization = await requireSuperadmin();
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
    return NextResponse.json(
      { error: "Invalid registration notification retry request." },
      { status: 400 }
    );
  }
  if (
    typeof body !== "object" ||
    body === null ||
    Array.isArray(body) ||
    !("eventId" in body) ||
    typeof body.eventId !== "string" ||
    !EVENT_ID_PATTERN.test(body.eventId)
  ) {
    return NextResponse.json(
      { error: "Choose a valid registration notification to retry." },
      { status: 400 }
    );
  }

  const result = await dispatchRegistrationNotification(
    authorization.admin,
    body.eventId
  );
  if (result.status === "sent") {
    return NextResponse.json({ status: "sent" });
  }
  if (result.status === "retryable") {
    return NextResponse.json(
      { status: "retryable", errorCode: result.code },
      { status: 202 }
    );
  }

  console.error("Registration notification retry did not complete:", {
    code: result.code,
  });
  return NextResponse.json(
    { status: "pending", error: "The notification remains queued for automatic retry." },
    { status: 202 }
  );
}
