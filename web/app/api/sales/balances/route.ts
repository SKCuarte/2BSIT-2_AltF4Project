import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

const PAGE_SIZE = 1000;

type DatabaseRow = Record<string, unknown>;
type Authorization = Awaited<ReturnType<typeof requireRight>>;
type AdminClient = Extract<Authorization, { status: "ok" }>["admin"];
type TransactionRow = {
  transno: string;
  salesdate: string | null;
  custno: string | null;
  sale_status: "Active" | "Inactive";
  is_deleted: boolean;
  sale_total: number | string | null;
  total_active_payments: number | string | null;
  outstanding_balance: number | string | null;
  unresolved_price_line_count: number;
  active_payment_count: number;
  inactive_payment_count: number;
  unresolved_active_payment_count: number;
};
type CustomerRow = {
  custno: string;
  custname: string | null;
  customer_status: "Active" | "Inactive";
  is_deleted: boolean;
  active_sale_count: number;
  outstanding_balance: number | string | null;
  unresolved_sale_count: number;
};
type ViewRows =
  | { rows: unknown[]; errorCode: null }
  | { rows: null; errorCode: string };

function isRecord(value: unknown): value is DatabaseRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMoney(value: unknown) {
  return value === null ||
    (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" && /^-?\d+(?:\.\d{1,2})?$/.test(value));
}

function isCount(value: unknown) {
  return typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0;
}

function isTransactionRow(value: unknown): value is TransactionRow {
  return isRecord(value) &&
    typeof value.transno === "string" &&
    (typeof value.salesdate === "string" || value.salesdate === null) &&
    (typeof value.custno === "string" || value.custno === null) &&
    (value.sale_status === "Active" || value.sale_status === "Inactive") &&
    typeof value.is_deleted === "boolean" &&
    isMoney(value.sale_total) &&
    isMoney(value.total_active_payments) &&
    isMoney(value.outstanding_balance) &&
    isCount(value.unresolved_price_line_count) &&
    isCount(value.active_payment_count) &&
    isCount(value.inactive_payment_count) &&
    isCount(value.unresolved_active_payment_count);
}

function isCustomerRow(value: unknown): value is CustomerRow {
  return isRecord(value) &&
    typeof value.custno === "string" &&
    (typeof value.custname === "string" || value.custname === null) &&
    (value.customer_status === "Active" || value.customer_status === "Inactive") &&
    typeof value.is_deleted === "boolean" &&
    isCount(value.active_sale_count) &&
    isMoney(value.outstanding_balance) &&
    isCount(value.unresolved_sale_count);
}

function errorResponse(
  authorization: Exclude<Awaited<ReturnType<typeof requireRight>>, { status: "ok" }>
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
          ? "Sign in to view sales balances."
          : status === 403
            ? "You do not have permission to view sales balances."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

function balanceViewsUnavailable() {
  return NextResponse.json(
    {
      error:
        "Sales balances are unavailable. Ask an administrator to verify that migration 057_application_sales_balance_views.sql is installed and the database API schema cache is current.",
    },
    { status: 503 }
  );
}

async function loadRows(
  admin: AdminClient,
  view: "sales_transaction_balances" | "customer_sales_balances",
  columns: string,
  orderColumn: "transno" | "custno",
  canViewInactive: boolean,
  filters: { statusColumn: "sale_status" | "customer_status" }
): Promise<ViewRows> {
  const rows: unknown[] = [];
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let query = admin
      .from(view)
      .select(columns)
      .order(orderColumn, { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1);
    if (!canViewInactive) {
      query = query
        .eq(filters.statusColumn, "Active")
        .eq("is_deleted", false);
    }

    const result = await query;
    if (result.error) {
      console.error("Sales balance query failed:", {
        view,
        code: result.error.code ?? "unknown",
      });
      return { rows: null, errorCode: result.error.code ?? "unknown" };
    }
    if (!Array.isArray(result.data)) {
      console.error("Sales balance query returned invalid data:", { view });
      return { rows: null, errorCode: "invalid_data" };
    }
    rows.push(...result.data);
    if (result.data.length < PAGE_SIZE) return { rows, errorCode: null };
  }
}

export async function GET() {
  const authorization = await requireRight("SALES", "VIEW_SALE_DETAIL");
  if (authorization.status !== "ok") {
    return errorResponse(authorization);
  }

  const canViewInactive =
    authorization.role === "Admin" || authorization.role === "Superadmin";
  let transactionResult: ViewRows;
  let customerResult: ViewRows;
  try {
    [transactionResult, customerResult] = await Promise.all([
      loadRows(
        authorization.admin,
        "sales_transaction_balances",
        "transno,salesdate,custno,sale_status,is_deleted,sale_total,total_active_payments,outstanding_balance,unresolved_price_line_count,active_payment_count,inactive_payment_count,unresolved_active_payment_count",
        "transno",
        canViewInactive,
        { statusColumn: "sale_status" }
      ),
      loadRows(
        authorization.admin,
        "customer_sales_balances",
        "custno,custname,customer_status,is_deleted,active_sale_count,outstanding_balance,unresolved_sale_count",
        "custno",
        canViewInactive,
        { statusColumn: "customer_status" }
      ),
    ]);
  } catch (error) {
    console.error("Sales balance query threw an error:", {
      code: isRecord(error) && typeof error.code === "string"
        ? error.code
        : "unknown",
    });
    transactionResult = { rows: null, errorCode: "unknown" };
    customerResult = { rows: null, errorCode: "unknown" };
  }

  const viewErrorCode =
    transactionResult.errorCode ?? customerResult.errorCode;
  if (viewErrorCode === "PGRST205" || viewErrorCode === "42P01") {
    return balanceViewsUnavailable();
  }
  const transactionRows = transactionResult.rows;
  const customerRows = customerResult.rows;
  if (
    !transactionRows ||
    !customerRows ||
    !transactionRows.every(isTransactionRow) ||
    !customerRows.every(isCustomerRow)
  ) {
    console.error("Sales balance views returned invalid or incomplete data.");
    return NextResponse.json(
      { error: "Unable to load sales balances. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      transactions: transactionRows.map((row) => ({
        trans_no: row.transno,
        sales_date: row.salesdate,
        customer_id: row.custno,
        status: row.sale_status,
        is_deleted: row.is_deleted,
        sale_total: row.sale_total === null ? null : String(row.sale_total),
        total_active_payments:
          row.total_active_payments === null
            ? null
            : String(row.total_active_payments),
        outstanding_balance:
          row.outstanding_balance === null
            ? null
            : String(row.outstanding_balance),
        unresolved_price_line_count: row.unresolved_price_line_count,
        active_payment_count: row.active_payment_count,
        inactive_payment_count: row.inactive_payment_count,
        unresolved_active_payment_count: row.unresolved_active_payment_count,
      })),
      customers: customerRows.map((row) => ({
        customer_id: row.custno,
        customer_name: row.custname,
        status: row.customer_status,
        is_deleted: row.is_deleted,
        active_sale_count: row.active_sale_count,
        outstanding_balance:
          row.outstanding_balance === null
            ? null
            : String(row.outstanding_balance),
        unresolved_sale_count: row.unresolved_sale_count,
      })),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
