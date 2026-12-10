import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import { parsePriceHistoryInput } from "@/lib/price-history";
import {
  mutatePriceHistory,
  priceHistoryAuthorizationError,
} from "@/lib/price-history-api";

type ProductPriceHistoryContext = {
  params: Promise<{ productId: string }>;
};

type PriceHistoryRecord = {
  effdate: string;
  unitprice: string;
  is_deleted: boolean;
  stamp?: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function productCode(context: ProductPriceHistoryContext) {
  const code = (await context.params).productId.trim();
  return code && Array.from(code).length <= 6 && !code.includes("\u0000")
    ? code
    : null;
}

function invalidHistoryList() {
  return NextResponse.json(
    { error: "Unable to load Price History. Please try again." },
    { status: 503 }
  );
}

export async function GET(
  request: Request,
  context: ProductPriceHistoryContext
) {
  const authorization = await requireRight("PRODUCT");
  if (authorization.status !== "ok") {
    return priceHistoryAuthorizationError(authorization);
  }

  const code = await productCode(context);
  if (!code) {
    return NextResponse.json({ error: "Enter a valid product code." }, { status: 400 });
  }

  const status = (new URL(request.url).searchParams.get("status") ?? "active")
    .toLowerCase();
  if (!["active", "inactive", "all"].includes(status)) {
    return NextResponse.json(
      { error: "Select a valid Price History status filter." },
      { status: 400 }
    );
  }
  const showStamp =
    authorization.role === "Admin" || authorization.role === "Superadmin";

  let productResult;
  let historyResult;
  try {
    productResult = await authorization.admin
      .from("product")
      .select("prodcode,description,unit,is_deleted")
      .eq("prodcode", code)
      .maybeSingle();
    if (productResult.error) {
      console.error("Price History product lookup failed:", {
        code: productResult.error.code ?? "unknown",
      });
      return invalidHistoryList();
    }
    if (!isRecord(productResult.data)) {
      return NextResponse.json(
        { error: "The selected product could not be found." },
        { status: 404 }
      );
    }
    if (
      typeof productResult.data.is_deleted !== "boolean" ||
      typeof productResult.data.prodcode !== "string" ||
      (typeof productResult.data.description !== "string" &&
        productResult.data.description !== null) ||
      (typeof productResult.data.unit !== "string" &&
        productResult.data.unit !== null)
    ) {
      console.error("Price History product lookup returned an invalid row.");
      return invalidHistoryList();
    }
    if (
      productResult.data.is_deleted &&
      authorization.role !== "Admin" &&
      authorization.role !== "Superadmin"
    ) {
      return NextResponse.json(
        { error: "Only administrators can view inactive products." },
        { status: 403 }
      );
    }

    let query = authorization.admin
      .from("pricehist")
      .select(
        showStamp
          ? "effdate,prodcode,unitprice,is_deleted,stamp"
          : "effdate,prodcode,unitprice,is_deleted"
      )
      .eq("prodcode", code);
    if (status === "active") query = query.eq("is_deleted", false);
    if (status === "inactive") query = query.eq("is_deleted", true);
    historyResult = await query.order("effdate", { ascending: false });
  } catch {
    console.error("Price History list query failed.");
    return invalidHistoryList();
  }

  if (historyResult.error || !Array.isArray(historyResult.data)) {
    console.error("Price History list query failed:", {
      code: historyResult.error?.code ?? "invalid_result",
    });
    return invalidHistoryList();
  }

  const records: PriceHistoryRecord[] = [];
  for (const row of historyResult.data) {
    if (
      !isRecord(row) ||
      row.prodcode !== code ||
      typeof row.effdate !== "string" ||
      (typeof row.unitprice !== "number" && typeof row.unitprice !== "string") ||
      !Number.isFinite(Number(row.unitprice)) ||
      typeof row.is_deleted !== "boolean" ||
      (showStamp
        ? typeof row.stamp !== "string" && row.stamp !== null
        : "stamp" in row)
    ) {
      console.error("Price History list query returned an invalid row.");
      return invalidHistoryList();
    }
    records.push({
      effdate: row.effdate,
      unitprice: String(row.unitprice),
      is_deleted: row.is_deleted,
      ...(showStamp
        ? { stamp: typeof row.stamp === "string" ? row.stamp : null }
        : {}),
    });
  }

  return NextResponse.json(
    {
      product: {
        product_id: productResult.data.prodcode,
        product_name: productResult.data.description,
        unit: productResult.data.unit,
      },
      records,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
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

export async function POST(
  request: Request,
  context: ProductPriceHistoryContext
) {
  const authorization = await requireRight("PRODUCT", "ADD_PRICE");
  if (authorization.status !== "ok") {
    return priceHistoryAuthorizationError(authorization);
  }

  const code = await productCode(context);
  if (!code) {
    return NextResponse.json({ error: "Enter a valid product code." }, { status: 400 });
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
    "ADD",
    code,
    null,
    parsed.input.effdate,
    parsed.input.unitprice
  );
}
