import { NextResponse } from "next/server";
import { normalizeAuditLogRows, paginateAuditLogRows, parseAuditLogQuery } from "@/lib/audit-log.mjs";
import { requireSuperadmin } from "@/lib/superadmin-route";

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireSuperadmin>>,
    { ok: true }
  >
) {
  const status =
    authorization.status === 401
      ? 401
      : authorization.status === 403
        ? 403
        : 503;

  return NextResponse.json(
    {
      error:
        status === 401
          ? "Sign in with an approved Superadmin account to view the audit log."
          : status === 403
            ? "Only an approved, active Superadmin with audit-log access may view these records."
            : "Unable to verify Superadmin access. Please try again.",
    },
    { status }
  );
}

function unavailable(code = "query_failed") {
  console.error("Audit log query failed:", { code });
  return NextResponse.json(
    { error: "Audit log is unavailable. Verify the approved audit-query dependency." },
    { status: 503 }
  );
}

function appUserId(value: unknown): string | null {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  }
  if (typeof value !== "string" || !/^[1-9]\d{0,18}$/.test(value)) {
    return null;
  }
  try {
    return BigInt(value) <= BigInt("9223372036854775807") ? value : null;
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const authorization = await requireSuperadmin();
  if (!authorization.ok) return authorizationError(authorization);

  const parsed = parseAuditLogQuery(new URL(request.url).searchParams);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  let accountResult;
  try {
    accountResult = await authorization.admin
      .from("app_user")
      .select("id")
      .eq("auth_user_id", authorization.user.id)
      .maybeSingle();
  } catch {
    return unavailable("actor_lookup_exception");
  }
  if (accountResult.error) {
    return unavailable(accountResult.error.code ?? "actor_lookup_failed");
  }

  const actorUserId = appUserId(accountResult.data?.id);
  if (!actorUserId) {
    console.error("Audit log actor identity could not be resolved.");
    return NextResponse.json(
      { error: "Your Superadmin identity could not be verified." },
      { status: 403 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("audit_log_query", {
      p_actor_user_id: actorUserId,
      p_start_date: parsed.filters.startDate,
      p_end_date: parsed.filters.endDate,
      p_table_name: parsed.filters.tableName,
      p_action: parsed.filters.action,
      p_actor: parsed.filters.actor,
    });
  } catch {
    return unavailable("rpc_exception");
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "Your account does not have permission to view audit records." },
        { status: 403 }
      );
    }
    return unavailable(result.error.code ?? "rpc_failed");
  }

  const rows = normalizeAuditLogRows(result.data);
  if (!rows) return unavailable("invalid_result");

  return NextResponse.json(paginateAuditLogRows(rows, parsed.page), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
