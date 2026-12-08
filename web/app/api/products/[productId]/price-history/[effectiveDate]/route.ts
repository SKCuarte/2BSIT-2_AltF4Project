import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import { parseEffectiveDate, parsePriceHistoryInput } from "@/lib/price-history";
import {
  mutatePriceHistory,
  priceHistoryAuthorizationError,
} from "@/lib/price-history-api";

type PriceHistoryRecordContext = {
  params: Promise<{ productId: string; effectiveDate: string }>;
};

async function recordKey(context: PriceHistoryRecordContext) {
  const params = await context.params;
  const productCode = params.productId.trim();
  const effdate = parseEffectiveDate(params.effectiveDate);
  return productCode &&
    Array.from(productCode).length <= 6 &&
    !productCode.includes("\u0000") &&
    effdate
    ? { productCode, effdate }
    : null;
}

async function readBody(request: Request) {
  try {
    return { body: await request.json(), error: null };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return { body: null, error: "Submit valid Price History data." };
    }
    throw error;
  }
}

export async function PUT(
  request: Request,
  context: PriceHistoryRecordContext
) {
  const authorization = await requireRight("PRODUCT", "EDIT_PRICE");
  if (authorization.status !== "ok") {
    return priceHistoryAuthorizationError(authorization);
  }

  const key = await recordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Product Code and Effective Date." },
      { status: 400 }
    );
  }
  const parsedBody = await readBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 });
  }
  const parsed = parsePriceHistoryInput(parsedBody.body);
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the highlighted Price History fields.",
        fieldErrors: parsed.fieldErrors,
      },
      { status: 400 }
    );
  }

  return mutatePriceHistory(
    authorization,
    "EDIT",
    key.productCode,
    key.effdate,
    parsed.input.effdate,
    parsed.input.unitprice
  );
}

export async function DELETE(
  _request: Request,
  context: PriceHistoryRecordContext
) {
  const authorization = await requireRight("PRODUCT", "DELETE_PRICE");
  if (authorization.status !== "ok") {
    return priceHistoryAuthorizationError(authorization);
  }

  const key = await recordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Product Code and Effective Date." },
      { status: 400 }
    );
  }

  return mutatePriceHistory(
    authorization,
    "DELETE",
    key.productCode,
    key.effdate,
    null,
    null
  );
}

export async function PATCH(
  request: Request,
  context: PriceHistoryRecordContext
) {
  const authorization = await requireRight("PRODUCT", "DELETE_PRICE");
  if (authorization.status !== "ok") {
    return priceHistoryAuthorizationError(authorization);
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return NextResponse.json(
      { error: "Only administrators can restore Price History records." },
      { status: 403 }
    );
  }

  const parsedBody = await readBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: "Submit a valid restore request." }, { status: 400 });
  }
  if (
    typeof parsedBody.body !== "object" ||
    parsedBody.body === null ||
    Array.isArray(parsedBody.body) ||
    Object.keys(parsedBody.body).length !== 1 ||
    !("is_deleted" in parsedBody.body) ||
    parsedBody.body.is_deleted !== false
  ) {
    return NextResponse.json(
      { error: "Submit a valid restore request." },
      { status: 400 }
    );
  }

  const key = await recordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Product Code and Effective Date." },
      { status: 400 }
    );
  }

  return mutatePriceHistory(
    authorization,
    "RESTORE",
    key.productCode,
    key.effdate,
    null,
    null
  );
}
