import { NextResponse } from "next/server";
import {
  provisionRegularUser,
  validateProvisioningInput,
} from "@/lib/admin-provisioning.mjs";
import { registrationEmailRedirect } from "@/lib/email-verification.mjs";
import { listManagedUsers } from "@/lib/user-management.mjs";
import { requireUserManager } from "@/lib/superadmin-route";

export async function GET(request: Request) {
  const authorization = await requireUserManager();
  if (!authorization.ok) {
    return NextResponse.json({ error: authorization.error }, { status: authorization.status });
  }

  const url = new URL(request.url);
  const result = await listManagedUsers(authorization.admin, authorization.role, {
    search: url.searchParams.get("search") ?? "",
    role: url.searchParams.get("role") ?? "",
    status: url.searchParams.get("status") ?? "",
    page: url.searchParams.get("page") ?? "1",
    pageSize: url.searchParams.get("pageSize") ?? "25",
  });
  if (result.status === "invalid") {
    return NextResponse.json(
      { error: "Invalid user search or filter." },
      { status: 400 }
    );
  }
  if (result.status === "forbidden") {
    return NextResponse.json(
      { error: "You cannot view users in that role." },
      { status: 403 }
    );
  }
  if (result.status === "unavailable") {
    console.error("Admin user list query failed:", { code: result.code });
    return NextResponse.json(
      { error: "Unable to load users. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const authorization = await requireUserManager();
  if (!authorization.ok) {
    return NextResponse.json({ error: authorization.error }, { status: authorization.status });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid account details." }, { status: 400 });
  }

  const input = validateProvisioningInput(body);
  if (!input) {
    return NextResponse.json(
      { error: "Enter a valid first name, last name, and email address." },
      { status: 400 }
    );
  }

  const redirectTo = registrationEmailRedirect(process.env.APP_BASE_URL);
  if (!redirectTo) {
    console.error("Admin provisioning verification URL is not configured.");
    return NextResponse.json({ error: "Account creation is temporarily unavailable." }, { status: 503 });
  }
  const result = await provisionRegularUser(authorization.admin, input, redirectTo);
  if (!result.ok) {
    return NextResponse.json({
      error: authorization.role === "Admin"
        ? "Unable to complete the account request. Contact an administrator."
        : result.error,
    }, { status: result.status });
  }

  if (authorization.role === "Admin") {
    return NextResponse.json({ ok: true }, { status: 201 });
  }
  return NextResponse.json(
    {
      approvalStatus: "Pending",
      temporaryPassword: result.temporaryPassword,
    },
    { status: 201 }
  );
}
