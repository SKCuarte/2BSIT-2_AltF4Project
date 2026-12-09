import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

type DatabaseRow = Record<string, unknown>;

function isRecord(value: unknown): value is DatabaseRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireRight>>,
    { status: "ok" }
  >
) {
  const status =
    authorization.status === "unauthenticated"
      ? 401
      : authorization.status === "unavailable"
        ? 503
        : 403;
  return NextResponse.json(
    {
      error:
        status === 401
          ? "Sign in to load sale options."
          : status === 403
            ? "You do not have access to sales records."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

function invalidOptions(code = "invalid_result") {
  console.error("Sales option query failed:", { code });
  return NextResponse.json(
    { error: "Unable to load customers and employees. Please try again." },
    { status: 503 }
  );
}

export async function GET() {
  let authorization = await requireRight("SALES", "ADD_SALE");
  if (authorization.status === "forbidden") {
    authorization = await requireRight("SALES", "EDIT_SALE");
  }
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  let customerResult;
  let employeeResult;
  try {
    [customerResult, employeeResult] = await Promise.all([
      authorization.admin
        .from("customer_active")
        .select("custno,custname")
        .order("custno", { ascending: true }),
      authorization.admin
        .from("employee_active")
        .select("empno,firstname,lastname")
        .order("empno", { ascending: true }),
    ]);
  } catch {
    return invalidOptions("query_exception");
  }

  if (
    customerResult.error ||
    !Array.isArray(customerResult.data) ||
    employeeResult.error ||
    !Array.isArray(employeeResult.data)
  ) {
    return invalidOptions(
      customerResult.error?.code ?? employeeResult.error?.code ?? "invalid_result"
    );
  }

  const customers = [];
  for (const row of customerResult.data) {
    if (
      !isRecord(row) ||
      typeof row.custno !== "string" ||
      (typeof row.custname !== "string" && row.custname !== null)
    ) {
      return invalidOptions();
    }
    customers.push({
      customer_id: row.custno,
      customer_name: row.custname ?? "",
    });
  }

  const employees = [];
  for (const row of employeeResult.data) {
    if (
      !isRecord(row) ||
      typeof row.empno !== "string" ||
      (typeof row.firstname !== "string" && row.firstname !== null) ||
      (typeof row.lastname !== "string" && row.lastname !== null)
    ) {
      return invalidOptions();
    }
    employees.push({
      employee_id: row.empno,
      employee_name: [row.firstname, row.lastname].filter(Boolean).join(" "),
    });
  }

  return NextResponse.json(
    { customers, employees },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
