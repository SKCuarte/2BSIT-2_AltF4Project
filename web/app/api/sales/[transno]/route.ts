import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import { parseSaleHeaderInput } from "@/lib/sales-header";
import {
  mutateSaleHeader,
  readSaleHeaderBody,
  restoreSaleHeader,
  saleHeaderAuthorizationError,
} from "@/lib/sales-header-api";

type SaleContext = {
  params: Promise<{ transno: string }>;
};

async function transactionNumber(context: SaleContext) {
  const value = (await context.params).transno.trim();
  return /^TR\d{6}$/.test(value) ? value : null;
}

export async function GET(_request: Request, context: SaleContext) {
  const authorization = await requireRight("SALES", "EDIT_SALE");
  if (authorization.status !== "ok") {
    return saleHeaderAuthorizationError(authorization);
  }

  const transno = await transactionNumber(context);
  if (!transno) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number." },
      { status: 400 }
    );
  }

  const canViewInactive =
    authorization.role === "Admin" || authorization.role === "Superadmin";
  let result;
  try {
    result = await authorization.admin
      .from(canViewInactive ? "sales" : "sales_active")
      .select("transno,salesdate,custno,empno,is_deleted")
      .eq("transno", transno)
      .maybeSingle();
  } catch {
    console.error("Sales header query failed:", { operation: "read" });
    return NextResponse.json(
      { error: "Unable to load this sale. Please try again." },
      { status: 503 }
    );
  }

  if (result.error) {
    console.error("Sales header query failed:", {
      operation: "read",
      code: result.error.code ?? "unknown",
    });
    return NextResponse.json(
      { error: "Unable to load this sale. Please try again." },
      { status: 503 }
    );
  }
  if (!result.data) {
    return NextResponse.json({ error: "The active Sale could not be found." }, {
      status: 404,
    });
  }
  if (
    typeof result.data.transno !== "string" ||
    (typeof result.data.salesdate !== "string" && result.data.salesdate !== null) ||
    (typeof result.data.custno !== "string" && result.data.custno !== null) ||
    (typeof result.data.empno !== "string" && result.data.empno !== null) ||
    typeof result.data.is_deleted !== "boolean"
  ) {
    console.error("Sales header query returned an invalid row.");
    return NextResponse.json(
      { error: "Unable to load this sale. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({
    sale: {
      trans_no: result.data.transno,
      sales_date: result.data.salesdate,
      customer_id: result.data.custno,
      employee_id: result.data.empno,
      status: result.data.is_deleted ? "Inactive" : "Active",
    },
  }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function PUT(request: Request, context: SaleContext) {
  const authorization = await requireRight("SALES", "EDIT_SALE");
  if (authorization.status !== "ok") {
    return saleHeaderAuthorizationError(authorization);
  }

  const transno = await transactionNumber(context);
  if (!transno) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number." },
      { status: 400 }
    );
  }

  const body = await readSaleHeaderBody(request);
  if (body.error) {
    return NextResponse.json({ error: body.error }, { status: 400 });
  }
  const parsed = parseSaleHeaderInput(body.body);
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

  return mutateSaleHeader(authorization, "EDIT", transno, parsed.input);
}

export async function DELETE(_request: Request, context: SaleContext) {
  const authorization = await requireRight("SALES", "DELETE_SALE");
  if (authorization.status !== "ok") {
    return saleHeaderAuthorizationError(authorization);
  }

  const transno = await transactionNumber(context);
  if (!transno) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number." },
      { status: 400 }
    );
  }

  return mutateSaleHeader(authorization, "DELETE", transno, null);
}

export async function PATCH(_request: Request, context: SaleContext) {
  const authorization = await requireRight("SALES", "DELETE_SALE");
  if (authorization.status !== "ok") {
    return saleHeaderAuthorizationError(authorization);
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return NextResponse.json(
      { error: "Only an Admin or Superadmin can restore sales." },
      { status: 403 }
    );
  }

  const transno = await transactionNumber(context);
  if (!transno) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number." },
      { status: 400 }
    );
  }

  return restoreSaleHeader(authorization, transno);
}
