import { NextResponse } from "next/server";
import { MUST_CHANGE_PASSWORD_KEY } from "@/lib/auth-policy.mjs";
import {
  completeApprovalSetupRedemption,
  inspectApprovalSetupToken,
  redeemApprovalSetupToken,
} from "@/lib/approval-notifications.mjs";
import {
  createSupabaseAdminClient,
  getSupabaseServerConfig,
} from "@/lib/supabase-admin";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid password update request." }, { status: 400 });
  }

  if (
    typeof body !== "object" || body === null || Array.isArray(body) ||
    !("setupToken" in body) || typeof body.setupToken !== "string" ||
    body.setupToken.length === 0
  ) {
    return NextResponse.json(
      { error: "Use the password setup link sent in your approval email." },
      { status: 403 }
    );
  }
  const validating = "action" in body && body.action === "validate";
  if (
    ("action" in body && !validating) ||
    (validating && Object.keys(body).some((key) => key !== "action" && key !== "setupToken")) ||
    (!validating && (!("password" in body) || typeof body.password !== "string"))
  ) {
    return NextResponse.json({ error: "Invalid password update request." }, { status: 400 });
  }
  if (!validating && "password" in body &&
      typeof body.password === "string" &&
      (body.password.length < 8 || body.password.length > 128)) {
    return NextResponse.json(
      { error: "Your new password must be between 8 and 128 characters." },
      { status: 400 }
    );
  }

  if (!getSupabaseServerConfig()) {
    console.error("Supabase authentication configuration is incomplete.");
    return NextResponse.json(
      { error: "Password setup is temporarily unavailable." },
      { status: 503 }
    );
  }

  const admin = createSupabaseAdminClient();
  const inspectedToken = await inspectApprovalSetupToken(admin, body.setupToken);
  if (inspectedToken.status === "unavailable") {
    console.error("Approval password token lookup failed:", { code: inspectedToken.code });
    return NextResponse.json(
      { error: "Password setup is temporarily unavailable." },
      { status: 503 }
    );
  }
  if (inspectedToken.status === "in_progress") {
    return NextResponse.json(
      { error: "Password setup is already being finalized. Contact the administrator before retrying." },
      { status: 409 }
    );
  }
  if (inspectedToken.status !== "ok") {
    return NextResponse.json(
      { error: "This password setup link is invalid or has expired." },
      { status: 400 }
    );
  }

  if (validating) {
    return NextResponse.json({ valid: true }, { headers: { "Cache-Control": "no-store" } });
  }
  if (!("password" in body) || typeof body.password !== "string") {
    return NextResponse.json({ error: "Invalid password update request." }, { status: 400 });
  }

  const { data: setupAuth, error: setupAuthError } =
    await admin.auth.admin.getUserById(inspectedToken.authUserId);
  if (setupAuthError) {
    console.error("Approval password Auth lookup failed:", {
      code: setupAuthError.status ?? "auth_user_lookup_failed",
    });
    return NextResponse.json(
      { error: "Password setup is temporarily unavailable." },
      { status: 503 }
    );
  }
  if (!setupAuth.user) {
    console.error("Approval password Auth identity was not found:", { code: "auth_user_not_found" });
    return NextResponse.json(
      { error: "This account cannot set a password. Contact the administrator." },
      { status: 409 }
    );
  }

  const redemption = await redeemApprovalSetupToken(admin, inspectedToken);
  if (redemption.status === "unavailable") {
    console.error("Approval password token redemption failed:", { code: redemption.code });
    return NextResponse.json(
      { error: "Password setup is temporarily unavailable." },
      { status: 503 }
    );
  }
  if (redemption.status !== "ok") {
    return NextResponse.json(
      { error: "This password setup link is invalid or has expired." },
      { status: 400 }
    );
  }

  let setupAuthUpdate;
  try {
    setupAuthUpdate = await admin.auth.admin.updateUserById(
      redemption.authUserId,
      {
        password: body.password,
        email_confirm: true,
        app_metadata: {
          ...setupAuth.user.app_metadata,
          [MUST_CHANGE_PASSWORD_KEY]: false,
        },
      }
    );
  } catch (error) {
    console.error("Approval password Auth update outcome is uncertain:", {
      code: error instanceof Error ? error.name : "auth_update_outcome_uncertain",
    });
    return NextResponse.json(
      { error: "Password setup outcome is being checked. Contact the administrator before retrying." },
      { status: 503 }
    );
  }

  if (
    !setupAuthUpdate || setupAuthUpdate.error ||
    setupAuthUpdate.data?.user?.id !== redemption.authUserId
  ) {
    console.error("Approval password Auth update outcome is uncertain:", {
      code: setupAuthUpdate?.error?.code ?? setupAuthUpdate?.error?.status ?? "unexpected_auth_response",
    });
    return NextResponse.json(
      { error: "Password setup outcome is being checked. Contact the administrator before retrying." },
      { status: 503 }
    );
  }

  const completion = await completeApprovalSetupRedemption(
    admin,
    inspectedToken.eventId,
    redemption.reservationId
  );
  if (completion.status !== "ok") {
    console.error("Approval password setup finalization failed:", { code: completion.code });
    return NextResponse.json(
      { error: "Password setup outcome is being checked. Contact the administrator before retrying." },
      { status: 503 }
    );
  }

  return NextResponse.json({ redirect: "/login?notice=password_set" });
}
