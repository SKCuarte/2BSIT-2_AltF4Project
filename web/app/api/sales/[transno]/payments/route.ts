import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import { parsePaymentInput } from "@/lib/payment-validation";

type PaymentContext = {
  params: Promise<{ transno: string }>;
};

type DatabaseRow = Record<string, unknown>;
type QueryResult = {
  data: unknown;
  error: { code?: string } | null;
};

function isRecord(value: unknown): value is DatabaseRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPaymentRpcUnavailable(error: unknown) {
  return isRecord(error) &&
    (error.code === "PGRST202" || error.code === "42883");
}

function isBalanceViewUnavailable(error: unknown) {
  return isRecord(error) &&
    (error.code === "PGRST205" || error.code === "42P01");
}

function isMoney(value: unknown) {
  return value === null ||
    (typeof value === "number" && Number.isFinite(value)) ||
    (typeof value === "string" && /^-?\d+(?:\.\d{1,2})?$/.test(value));
}

function balanceViewUnavailable() {
  return NextResponse.json(
    {
      error:
        "Sales balances are unavailable. Ask an administrator to verify that migration 057_application_sales_balance_views.sql is installed and the database API schema cache is current.",
    },
    { status: 503 }
  );
}

function paymentRpcUnavailable() {
  return NextResponse.json(
    {
      error:
        "Payment recording is unavailable. Ask an administrator to verify that migration 053_record_payment.sql is installed and the database API schema cache is current.",
    },
    { status: 503 }
  );
}

function isValidTransno(value: string) {
  return /^TR\d{6}$/.test(value);
}

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireRight>>,
    { status: "ok" }
  >,
  operation: "view" | "record"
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
          ? "Sign in to view transaction payments."
          : status === 403
            ? operation === "record"
              ? "Only Admins and Superadmins may record payments."
              : "You do not have permission to view transaction payments."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

function invalidHistory() {
  console.error("Transaction payment history query returned invalid data.");
  return NextResponse.json(
    { error: "Unable to load payment history. Please try again." },
    { status: 503 }
  );
}

export async function GET(_request: Request, context: PaymentContext) {
  const authorization = await requireRight("SALES", "VIEW_SALE_DETAIL");
  if (authorization.status !== "ok") {
    return authorizationError(authorization, "view");
  }

  const transno = (await context.params).transno;
  if (!isValidTransno(transno)) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number." },
      { status: 400 }
    );
  }

  const canViewInactive =
    authorization.role === "Admin" || authorization.role === "Superadmin";
  let saleResult;
  try {
    saleResult = await authorization.admin
      .from(canViewInactive ? "sales" : "sales_active")
      .select("transno,salesdate,custno,status,is_deleted")
      .eq("transno", transno)
      .maybeSingle();
  } catch {
    console.error("Transaction header query failed for payment history.");
    return invalidHistory();
  }

  if (saleResult.error) return invalidHistory();
  if (!saleResult.data) {
    return NextResponse.json(
      { error: "Sale could not be found." },
      { status: 404 }
    );
  }

  const sale = saleResult.data;
  if (
    !isRecord(sale) ||
    sale.transno !== transno ||
    (typeof sale.salesdate !== "string" && sale.salesdate !== null) ||
    (typeof sale.custno !== "string" && sale.custno !== null) ||
    (sale.status !== "Active" && sale.status !== "Inactive") ||
    typeof sale.is_deleted !== "boolean"
  ) {
    return invalidHistory();
  }

  let paymentsResult;
  let balanceResult;
  let customerResult: QueryResult = { data: null, error: null };
  try {
    const paymentsQuery = authorization.admin
      .from("payment")
      .select("orno,paydate,amount,transno,status,is_deleted")
      .eq("transno", transno);
    if (!canViewInactive) paymentsQuery.eq("is_deleted", false);

    [paymentsResult, balanceResult] = await Promise.all([
      paymentsQuery.order("paydate", { ascending: false }),
      authorization.admin
        .from("sales_transaction_balances")
        .select(
          "transno,sale_total,total_active_payments,outstanding_balance,unresolved_price_line_count,unresolved_active_payment_count"
        )
        .eq("transno", transno)
        .maybeSingle(),
    ]);
    if (sale.custno) {
      customerResult = await authorization.admin
        .from("customer")
        .select("custno,custname,payterm,status")
        .eq("custno", sale.custno)
        .maybeSingle();
    }
  } catch {
    console.error("Transaction payment summary query failed.");
    return invalidHistory();
  }

  if (balanceResult.error && isBalanceViewUnavailable(balanceResult.error)) {
    return balanceViewUnavailable();
  }
  if (
    paymentsResult.error ||
    !Array.isArray(paymentsResult.data) ||
    balanceResult.error ||
    !isRecord(balanceResult.data) ||
    balanceResult.data.transno !== transno ||
    !isMoney(balanceResult.data.sale_total) ||
    !isMoney(balanceResult.data.total_active_payments) ||
    !isMoney(balanceResult.data.outstanding_balance) ||
    typeof balanceResult.data.unresolved_price_line_count !== "number" ||
    !Number.isInteger(balanceResult.data.unresolved_price_line_count) ||
    balanceResult.data.unresolved_price_line_count < 0 ||
    typeof balanceResult.data.unresolved_active_payment_count !== "number" ||
    !Number.isInteger(balanceResult.data.unresolved_active_payment_count) ||
    balanceResult.data.unresolved_active_payment_count < 0 ||
    customerResult.error
  ) {
    return invalidHistory();
  }

  const payments = [];
  for (const row of paymentsResult.data) {
    if (
      !isRecord(row) ||
      typeof row.orno !== "string" ||
      (typeof row.paydate !== "string" && row.paydate !== null) ||
      (typeof row.amount !== "number" &&
        typeof row.amount !== "string" &&
        row.amount !== null) ||
      row.transno !== transno ||
      typeof row.is_deleted !== "boolean" ||
      (!canViewInactive && row.is_deleted) ||
      (row.status !== "Active" && row.status !== "Inactive")
    ) {
      return invalidHistory();
    }
    payments.push({
      payment_id: row.orno,
      payment_date: row.paydate,
      payment_amount: row.amount === null ? null : String(row.amount),
      status: row.status,
    });
  }

  const balanceRow = balanceResult.data;
  const balance = {
    sale_total:
      balanceRow.sale_total === null ? null : String(balanceRow.sale_total),
    total_active_payments:
      balanceRow.total_active_payments === null
        ? null
        : String(balanceRow.total_active_payments),
    remaining_balance:
      balanceRow.outstanding_balance === null
        ? null
        : String(balanceRow.outstanding_balance),
    unresolved_active_amount:
      balanceRow.unresolved_active_payment_count > 0,
    unresolved_price_line_count:
      balanceRow.unresolved_price_line_count,
  };
  const customer = customerResult.data;
  if (
    customer !== null &&
    (!isRecord(customer) ||
      customer.custno !== sale.custno ||
      (typeof customer.custname !== "string" && customer.custname !== null) ||
      (typeof customer.payterm !== "string" && customer.payterm !== null) ||
      (customer.status !== "Active" && customer.status !== "Inactive"))
  ) {
    return invalidHistory();
  }

  return NextResponse.json(
    {
      sale: {
        trans_no: sale.transno,
        sales_date: sale.salesdate,
        status: sale.status,
        customer_id: sale.custno,
        customer_name:
          isRecord(customer) && typeof customer.custname === "string"
            ? customer.custname
            : "",
        payment_terms:
          isRecord(customer) && typeof customer.payterm === "string"
            ? customer.payterm
            : null,
      },
      payments,
      balance,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request, context: PaymentContext) {
  const authorization = await requireRight("SALES");
  if (authorization.status !== "ok") {
    return authorizationError(authorization, "record");
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return authorizationError({ status: "forbidden" }, "record");
  }

  const transno = (await context.params).transno;
  if (!isValidTransno(transno)) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number." },
      { status: 400 }
    );
  }
  if (!authorization.authUserId) {
    console.error("Payment recording denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Sales access is temporarily unavailable." },
      { status: 503 }
    );
  }

  const requestId = request.headers.get("Idempotency-Key") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) {
    return NextResponse.json(
      { error: "Submit a valid payment request key and try again." },
      { status: 400 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return NextResponse.json(
        { error: "Submit valid payment details." },
        { status: 400 }
      );
    }
    throw error;
  }

  const parsed = parsePaymentInput(body);
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the payment fields and try again.",
        ...(Object.keys(parsed.fieldErrors).length > 0
          ? { fieldErrors: parsed.fieldErrors }
          : {}),
      },
      { status: 400 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("record_payment", {
      p_transno: transno,
      p_paydate: parsed.input.payment_date,
      p_amount: parsed.input.payment_amount,
      p_actor_auth_user_id: authorization.authUserId,
      p_request_id: requestId,
    });
  } catch (error) {
    if (isPaymentRpcUnavailable(error)) return paymentRpcUnavailable();
    console.error("Payment creation RPC failed:", {
      code: isRecord(error) && typeof error.code === "string"
        ? error.code
        : "unknown",
    });
    return NextResponse.json(
      { error: "Unable to record this payment. Please try again." },
      { status: 503 }
    );
  }

  if (result.error) {
    const code = result.error.code;
    if (isPaymentRpcUnavailable(result.error)) return paymentRpcUnavailable();
    if (code === "42501") {
      return NextResponse.json(
        { error: "Only Admins and Superadmins may record payments." },
        { status: 403 }
      );
    }
    if (code === "P0002") {
      return NextResponse.json(
        { error: "The active Sale could not be found." },
        { status: 404 }
      );
    }
    if (code === "55000") {
      return NextResponse.json(
        { error: "Payments cannot be recorded against an inactive Sale." },
        { status: 409 }
      );
    }
    if (code === "22023" || code === "22003" || code === "23514") {
      return NextResponse.json(
        { error: "Correct the payment fields and try again." },
        { status: 400 }
      );
    }
    console.error("Payment creation RPC returned an error:", {
      code: typeof code === "string" ? code : "unknown",
    });
    return NextResponse.json(
      { error: "Unable to record this payment. Please try again." },
      { status: 503 }
    );
  }

  const payment = result.data;
  if (
    !isRecord(payment) ||
    typeof payment.orno !== "string" ||
    !/^OR\d{6}$/.test(payment.orno) ||
    payment.transno !== transno ||
    payment.paydate !== parsed.input.payment_date ||
    String(payment.amount) !== parsed.input.payment_amount ||
    typeof payment.replayed !== "boolean"
  ) {
    console.error("Payment creation RPC returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to verify the recorded payment. Refresh payment history." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      payment: {
        payment_id: payment.orno,
        trans_no: payment.transno,
        payment_date: payment.paydate,
        payment_amount: String(payment.amount),
      },
      replayed: payment.replayed,
    },
    { status: payment.replayed ? 200 : 201 }
  );
}
