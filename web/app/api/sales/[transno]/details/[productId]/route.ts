import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import { parseSaleDetailInput } from "@/lib/sales-details";
import {
  mutateSaleDetail,
  parseSaleDetailKey,
  readSaleDetailBody,
  restoreSaleDetail,
  salesDetailAuthorizationError,
} from "@/lib/sales-details-api";

type SaleDetailRecordContext = {
  params: Promise<{ transno: string; productId: string }>;
};

async function recordKey(context: SaleDetailRecordContext) {
  const params = await context.params;
  const transno = params.transno.trim();
  const productId = parseSaleDetailKey(params.productId);
  return /^TR\d{6}$/.test(transno) && productId
    ? { transno, productId }
    : null;
}

export async function PUT(
  request: Request,
  context: SaleDetailRecordContext
) {
  const authorization = await requireRight("SALES", "EDIT_SALE_DETAIL");
  if (authorization.status !== "ok") {
    return salesDetailAuthorizationError(authorization);
  }

  const key = await recordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number and Product." },
      { status: 400 }
    );
  }

  const parsedBody = await readSaleDetailBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 });
  }
  const parsed = parseSaleDetailInput(parsedBody.body);
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the Sale Detail fields and try again.",
        ...(Object.keys(parsed.fieldErrors).length
          ? { fieldErrors: parsed.fieldErrors }
          : {}),
      },
      { status: 400 }
    );
  }

  return mutateSaleDetail(
    authorization,
    "EDIT",
    key.transno,
    key.productId,
    parsed.input.product_id,
    parsed.input.quantity
  );
}

export async function DELETE(
  _request: Request,
  context: SaleDetailRecordContext
) {
  const authorization = await requireRight("SALES", "DELETE_SALE_DETAIL");
  if (authorization.status !== "ok") {
    return salesDetailAuthorizationError(authorization);
  }

  const key = await recordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number and Product." },
      { status: 400 }
    );
  }

  return mutateSaleDetail(
    authorization,
    "DELETE",
    key.transno,
    key.productId,
    null,
    null
  );
}

export async function PATCH(
  _request: Request,
  context: SaleDetailRecordContext
) {
  const authorization = await requireRight("SALES", "DELETE_SALE_DETAIL");
  if (authorization.status !== "ok") {
    return salesDetailAuthorizationError(authorization);
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return NextResponse.json(
      { error: "Only an Admin or Superadmin can restore Sale Details." },
      { status: 403 }
    );
  }

  const key = await recordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number and Product." },
      { status: 400 }
    );
  }

  return restoreSaleDetail(authorization, key.transno, key.productId);
}
