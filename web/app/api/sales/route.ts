
import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import {
  calculateSalesTotals,
  type PriceHistoryForTotal,
  type SaleDetailForTotal,
  type SaleListItem,
  type SaleTotalHeader,
} from "@/lib/sales-list";

type DatabaseRow = Record<string, unknown>;

type SaleHeaderInput = {
  sales_date: string;
  customer_id: string;
  employee_id: string;
};

type SaleHeaderFieldErrors = Partial<
  Record<keyof SaleHeaderInput, string>
>;

function isRecord(value: unknown): value is DatabaseRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseSaleHeaderInput(
  value: unknown
):
  | { input: SaleHeaderInput; fieldErrors: SaleHeaderFieldErrors }
  | { input: null; fieldErrors: SaleHeaderFieldErrors } {
  const fieldErrors: SaleHeaderFieldErrors = {};
  const allowedFields = new Set([
    "sales_date",
    "customer_id",
    "employee_id",
  ]);

  if (!isRecord(value)) {
    return { input: null, fieldErrors };
  }

  if (Object.keys(value).some((field) => !allowedFields.has(field))) {
    return { input: null, fieldErrors };
  }

  const body = value;

  let salesDate = "";

  if (
    typeof body.sales_date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(body.sales_date)
  ) {
    fieldErrors.sales_date = "Enter a valid sales date.";
  } else {
    const parsedDate = new Date(`${body.sales_date}T00:00:00.000Z`);

    if (
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== body.sales_date
    ) {
      fieldErrors.sales_date = "Enter a valid sales date.";
    } else {
      salesDate = body.sales_date;
    }
  }

  function requiredIdentifier(
    field: "customer_id" | "employee_id",
    label: string,
    maxLength: number
  ): string {
    const raw = body[field];

    if (typeof raw !== "string") {
      fieldErrors[field] = `Select a valid ${label}.`;
      return "";
    }

    const identifier = raw.trim();

    if (
      !identifier ||
      Array.from(identifier).length > maxLength ||
      identifier.includes("\u0000")
    ) {
      fieldErrors[field] =
        `${label} must be between 1 and ${maxLength} characters.`;
      return "";
    }

    return identifier;
  }

  const customerId = requiredIdentifier(
    "customer_id",
    "customer number",
    10
  );

  const employeeId = requiredIdentifier(
    "employee_id",
    "employee number",
    5
  );

  if (Object.keys(fieldErrors).length > 0) {
    return { input: null, fieldErrors };
  }

  return {
    input: {
      sales_date: salesDate,
      customer_id: customerId,
      employee_id: employeeId,
    },
    fieldErrors,
  };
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
          ? "Sign in to view sales."
          : status === 403
            ? "You do not have access to sales records."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

function saleCreationAuthorizationError(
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
          ? "Sign in to add sales."
          : status === 403
            ? "You do not have permission to add sales."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

function invalidSalesList(code = "invalid_result") {
  console.error("Sales list query failed:", { code });

  return NextResponse.json(
    { error: "Unable to load sales. Please try again." },
    { status: 503 }
  );
}

function isSaleHeader(value: unknown): value is SaleTotalHeader & {
  custno: string | null;
  empno: string | null;
  is_deleted: boolean;
  stamp: string | null;
} {
  return isRecord(value) &&
    typeof value.transno === "string" &&
    (typeof value.salesdate === "string" || value.salesdate === null) &&
    (typeof value.custno === "string" || value.custno === null) &&
    (typeof value.empno === "string" || value.empno === null) &&
    typeof value.is_deleted === "boolean" &&
    (typeof value.stamp === "string" || value.stamp === null);
}

function isCustomer(value: unknown): value is {
  custno: string;
  custname: string | null;
} {
  return isRecord(value) &&
    typeof value.custno === "string" &&
    (typeof value.custname === "string" || value.custname === null);
}

function isEmployee(value: unknown): value is {
  empno: string;
  firstname: string | null;
  lastname: string | null;
} {
  return isRecord(value) &&
    typeof value.empno === "string" &&
    (typeof value.firstname === "string" || value.firstname === null) &&
    (typeof value.lastname === "string" || value.lastname === null);
}

function isSaleDetail(value: unknown): value is SaleDetailForTotal {
  return isRecord(value) &&
    typeof value.transno === "string" &&
    typeof value.prodcode === "string" &&
    (typeof value.quantity === "number" ||
      typeof value.quantity === "string" ||
      value.quantity === null);
}

function isPriceHistory(value: unknown): value is PriceHistoryForTotal {
  return isRecord(value) &&
    typeof value.prodcode === "string" &&
    typeof value.effdate === "string" &&
    (typeof value.unitprice === "number" ||
      typeof value.unitprice === "string" ||
      value.unitprice === null);
}

function employeeName(employee: {
  firstname: string | null;
  lastname: string | null;
}) {
  return [employee.firstname, employee.lastname].filter(Boolean).join(" ");
}

export async function GET() {
  const authorization = await requireRight("SALES");

  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const canViewInactive =
    authorization.role === "Admin" || authorization.role === "Superadmin";

  const salesTable = canViewInactive ? "sales" : "sales_active";

  let salesResult;

  try {
    salesResult = await authorization.admin
      .from(salesTable)
      .select("transno,salesdate,custno,empno,is_deleted,stamp")
      .order("transno", { ascending: true });
  } catch {
    return invalidSalesList("query_exception");
  }

  if (salesResult.error || !Array.isArray(salesResult.data)) {
    return invalidSalesList(salesResult.error?.code ?? "invalid_result");
  }

  const headers: (SaleTotalHeader & {
    custno: string | null;
    empno: string | null;
    is_deleted: boolean;
    stamp: string | null;
  })[] = [];

  for (const row of salesResult.data) {
    if (!isSaleHeader(row)) return invalidSalesList();
    headers.push(row);
  }

  const saleNumbers = headers.map((sale) => sale.transno);

  const customerNumbers = [...new Set(
    headers.flatMap((sale) => sale.custno ? [sale.custno] : [])
  )];

  const employeeNumbers = [...new Set(
    headers.flatMap((sale) => sale.empno ? [sale.empno] : [])
  )];

  let customers: unknown[] = [];
  let employees: unknown[] = [];

  try {
    const [customerResult, employeeResult] = await Promise.all([
      customerNumbers.length
        ? authorization.admin
            .from(canViewInactive ? "customer" : "customer_active")
            .select("custno,custname")
            .in("custno", customerNumbers)
        : Promise.resolve({ data: [], error: null }),

      employeeNumbers.length
        ? authorization.admin
            .from(canViewInactive ? "employee" : "employee_active")
            .select("empno,firstname,lastname")
            .in("empno", employeeNumbers)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (
      customerResult.error ||
      !Array.isArray(customerResult.data) ||
      employeeResult.error ||
      !Array.isArray(employeeResult.data)
    ) {
      return invalidSalesList(
        customerResult.error?.code ??
          employeeResult.error?.code ??
          "invalid_result"
      );
    }

    customers = customerResult.data;
    employees = employeeResult.data;
  } catch {
    return invalidSalesList("related_record_query_exception");
  }

  const customerNames = new Map<string, string>();

  for (const row of customers) {
    if (!isCustomer(row)) return invalidSalesList();
    customerNames.set(row.custno, row.custname ?? "");
  }

  const employeeNames = new Map<string, string>();

  for (const row of employees) {
    if (!isEmployee(row)) return invalidSalesList();
    employeeNames.set(row.empno, employeeName(row));
  }

  const details: SaleDetailForTotal[] = [];

  if (saleNumbers.length) {
    let detailResult;

    try {
      detailResult = await authorization.admin
        .from("salesdetail_active")
        .select("transno,prodcode,quantity")
        .in("transno", saleNumbers);
    } catch {
      return invalidSalesList("sales_detail_query_exception");
    }

    if (detailResult.error || !Array.isArray(detailResult.data)) {
      return invalidSalesList(detailResult.error?.code ?? "invalid_result");
    }

    for (const row of detailResult.data) {
      if (!isSaleDetail(row)) return invalidSalesList();
      details.push(row);
    }
  }

  const productCodes = [...new Set(
    details.map((detail) => detail.prodcode)
  )];

  const latestSaleDate = headers
    .map((sale) => sale.salesdate)
    .filter((date): date is string => date !== null)
    .sort()
    .at(-1);

  const prices: PriceHistoryForTotal[] = [];

  if (productCodes.length && latestSaleDate) {
    let priceResult;

    try {
      priceResult = await authorization.admin
        .from("pricehist_active")
        .select("prodcode,effdate,unitprice")
        .in("prodcode", productCodes)
        .lte("effdate", latestSaleDate)
        .order("effdate", { ascending: false });
    } catch {
      return invalidSalesList("price_history_query_exception");
    }

    if (priceResult.error || !Array.isArray(priceResult.data)) {
      return invalidSalesList(priceResult.error?.code ?? "invalid_result");
    }

    for (const row of priceResult.data) {
      if (!isPriceHistory(row)) return invalidSalesList();
      prices.push(row);
    }
  }

  const totals = calculateSalesTotals(headers, details, prices);

  const sales: SaleListItem[] = headers.map((sale) => ({
    trans_no: sale.transno,
    sales_date: sale.salesdate,
    customer_id: sale.custno,
    customer_name: sale.custno
      ? customerNames.get(sale.custno) ?? ""
      : "",
    employee_id: sale.empno,
    employee_name: sale.empno
      ? employeeNames.get(sale.empno) ?? ""
      : "",
    total: totals.get(sale.transno) ?? null,
    status: sale.is_deleted ? "Inactive" : "Active",
    stamp: sale.stamp ?? "",
  }));

  return NextResponse.json(
    { sales },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const authorization = await requireRight("SALES", "ADD_SALE");

  if (authorization.status !== "ok") {
    return saleCreationAuthorizationError(authorization);
  }

  let body: unknown;

  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return NextResponse.json(
        { error: "Submit valid Sales header data." },
        { status: 400 }
      );
    }

    throw error;
  }

  const parsed = parseSaleHeaderInput(body);

  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the Sales header fields and try again.",
        ...(Object.keys(parsed.fieldErrors).length > 0
          ? { fieldErrors: parsed.fieldErrors }
          : {}),
      },
      { status: 400 }
    );
  }

  let result;

  try {
    result = await authorization.admin.rpc("create_sales_header", {
      p_salesdate: parsed.input.sales_date,
      p_custno: parsed.input.customer_id,
      p_empno: parsed.input.employee_id,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch {
    console.error("Sales header create query failed.");

    return NextResponse.json(
      { error: "Unable to save this sale. Please try again." },
      { status: 503 }
    );
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to add sales." },
        { status: 403 }
      );
    }

    if (result.error.code === "23503") {
      return NextResponse.json(
        { error: "Select an active customer and employee." },
        { status: 400 }
      );
    }

    if (result.error.code === "22023") {
      return NextResponse.json(
        { error: "Correct the Sales header fields and try again." },
        { status: 400 }
      );
    }

    if (result.error.code === "23505") {
      console.error("Generated Sales transaction number already exists.");

      return NextResponse.json(
        { error: "Unable to generate a unique transaction number. Please try again." },
        { status: 503 }
      );
    }

    console.error("Sales header create query failed:", {
      code: result.error.code ?? "unknown",
    });

    return NextResponse.json(
      { error: "Unable to save this sale. Please try again." },
      { status: 503 }
    );
  }

  if (
    !isRecord(result.data) ||
    typeof result.data.transno !== "string" ||
    !/^TR\d{6}$/.test(result.data.transno) ||
    result.data.salesdate !== parsed.input.sales_date ||
    result.data.custno !== parsed.input.customer_id ||
    result.data.empno !== parsed.input.employee_id ||
    result.data.is_deleted !== false ||
    (typeof result.data.stamp !== "string" &&
      result.data.stamp !== null)
  ) {
    console.error("Sales header create query returned an invalid row.");

    return NextResponse.json(
      { error: "Unable to save this sale. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    {
      sale: {
        trans_no: result.data.transno,
        sales_date: result.data.salesdate,
        customer_id: result.data.custno,
        employee_id: result.data.empno,
      },
    },
    { status: 201 }
  );
}
