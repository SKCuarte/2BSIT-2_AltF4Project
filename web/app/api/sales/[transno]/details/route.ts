import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import {
  calculateSalesTotals,
  type PriceHistoryForTotal,
  type SaleDetailForTotal,
  type SaleTotalHeader,
} from "@/lib/sales-list";
import {
  calculateSalesLineAmount,
  parseSaleDetailInput,
} from "@/lib/sales-details";
import {
  mutateSaleDetail,
  readSaleDetailBody,
  salesDetailAuthorizationError,
} from "@/lib/sales-details-api";

type SaleDetailContext = {
  params: Promise<{ transno: string }>;
};

type DatabaseRow = Record<string, unknown>;

function isRecord(value: unknown): value is DatabaseRow {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSaleHeader(value: unknown): value is SaleTotalHeader & {
  is_deleted: boolean;
} {
  return isRecord(value) &&
    typeof value.transno === "string" &&
    (typeof value.salesdate === "string" || value.salesdate === null) &&
    typeof value.is_deleted === "boolean";
}

function isSaleDetail(
  value: unknown,
  includeAdministrativeFields: boolean
): value is SaleDetailForTotal & {
  stamp?: string | null;
  is_deleted?: boolean;
} {
  const quantity =
    isRecord(value) ? value.quantity : undefined;
  const validQuantity =
    typeof quantity === "number"
      ? Number.isFinite(quantity) && quantity > 0
      : typeof quantity === "string" &&
        /^\d+(?:\.\d{1,2})?$/.test(quantity) &&
        Number(quantity) > 0;

  return isRecord(value) &&
    typeof value.transno === "string" &&
    typeof value.prodcode === "string" &&
    validQuantity &&
    (includeAdministrativeFields
      ? typeof value.is_deleted === "boolean" &&
        (typeof value.stamp === "string" || value.stamp === null)
      : !("stamp" in value) && !("is_deleted" in value));
}

function isProduct(value: unknown): value is {
  prodcode: string;
  description: string | null;
  unit: string | null;
  is_deleted: boolean;
} {
  return isRecord(value) &&
    typeof value.prodcode === "string" &&
    (typeof value.description === "string" || value.description === null) &&
    (typeof value.unit === "string" || value.unit === null) &&
    typeof value.is_deleted === "boolean";
}

function isPriceHistory(value: unknown): value is PriceHistoryForTotal {
  const unitPrice =
    isRecord(value) ? value.unitprice : undefined;
  const validUnitPrice =
    unitPrice === null ||
    (typeof unitPrice === "number" && Number.isFinite(unitPrice)) ||
    (typeof unitPrice === "string" &&
      /^\d+(?:\.\d{1,2})?$/.test(unitPrice) &&
      Number.isFinite(Number(unitPrice)));

  return isRecord(value) &&
    typeof value.prodcode === "string" &&
    typeof value.effdate === "string" &&
    validUnitPrice;
}

async function transactionNumber(context: SaleDetailContext) {
  const value = (await context.params).transno.trim();
  return /^TR\d{6}$/.test(value) ? value : null;
}

function invalidSaleDetails(code = "invalid_result") {
  console.error("Sales Detail query failed:", { code });
  return NextResponse.json(
    { error: "Unable to load Sale Details. Please try again." },
    { status: 503 }
  );
}

export async function GET(
  _request: Request,
  context: SaleDetailContext
) {
  const authorization = await requireRight("SALES", "VIEW_SALE_DETAIL");
  if (authorization.status !== "ok") {
    return salesDetailAuthorizationError(authorization);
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
  const salesTable = canViewInactive ? "sales" : "sales_active";

  let saleResult;
  try {
    saleResult = await authorization.admin
      .from(salesTable)
      .select("transno,salesdate,is_deleted")
      .eq("transno", transno)
      .maybeSingle();
  } catch {
    return invalidSaleDetails("sale_query_exception");
  }
  if (saleResult.error) {
    return invalidSaleDetails(saleResult.error.code ?? "sale_query_failed");
  }
  if (saleResult.data === null) {
    return NextResponse.json({ error: "Sale could not be found." }, { status: 404 });
  }
  if (!isSaleHeader(saleResult.data)) return invalidSaleDetails();

  let detailResult;
  let activeProductResult;
  try {
    [detailResult, activeProductResult] = await Promise.all([
      authorization.admin
        .from(canViewInactive ? "salesdetail" : "salesdetail_active")
        .select(canViewInactive
          ? "transno,prodcode,quantity,is_deleted,stamp"
          : "transno,prodcode,quantity")
        .eq("transno", transno)
        .order("prodcode", { ascending: true }),
      authorization.admin
        .from("product_active")
        .select("prodcode,description,unit,is_deleted")
        .order("prodcode", { ascending: true }),
    ]);
  } catch {
    return invalidSaleDetails("detail_or_product_query_exception");
  }
  if (
    detailResult.error ||
    !Array.isArray(detailResult.data) ||
    activeProductResult.error ||
    !Array.isArray(activeProductResult.data)
  ) {
    return invalidSaleDetails(
      detailResult.error?.code ??
        activeProductResult.error?.code ??
        "invalid_result"
    );
  }

  const details: (SaleDetailForTotal & {
    stamp?: string | null;
    is_deleted?: boolean;
  })[] = [];
  for (const row of detailResult.data) {
    if (!isSaleDetail(row, canViewInactive) || row.transno !== transno) {
      return invalidSaleDetails();
    }
    details.push(row);
  }

  const activeProducts = [];
  for (const row of activeProductResult.data) {
    if (!isProduct(row) || row.is_deleted) return invalidSaleDetails();
    activeProducts.push(row);
  }

  const productCodes = [...new Set([
    ...details.map((detail) => detail.prodcode),
    ...activeProducts.map((product) => product.prodcode),
  ])];

  let productRows: unknown[] = [];
  let priceRows: unknown[] = [];
  if (productCodes.length) {
    try {
      const [products, prices] = await Promise.all([
        authorization.admin
          .from("product")
          .select("prodcode,description,unit,is_deleted")
          .in("prodcode", productCodes),
        saleResult.data.salesdate
          ? authorization.admin
              .from("pricehist_active")
              .select("prodcode,effdate,unitprice")
              .in("prodcode", productCodes)
              .lte("effdate", saleResult.data.salesdate)
              .order("effdate", { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (
        products.error ||
        !Array.isArray(products.data) ||
        prices.error ||
        !Array.isArray(prices.data)
      ) {
        return invalidSaleDetails(
          products.error?.code ?? prices.error?.code ?? "invalid_result"
        );
      }
      productRows = products.data;
      priceRows = prices.data;
    } catch {
      return invalidSaleDetails("product_or_price_query_exception");
    }
  }

  const productsByCode = new Map<string, {
    prodcode: string;
    description: string | null;
    unit: string | null;
    is_deleted: boolean;
  }>();
  for (const row of productRows) {
    if (!isProduct(row)) return invalidSaleDetails();
    productsByCode.set(row.prodcode, row);
  }
  for (const detail of details) {
    if (!productsByCode.has(detail.prodcode)) return invalidSaleDetails();
  }

  const prices: PriceHistoryForTotal[] = [];
  const latestPriceByProduct = new Map<string, PriceHistoryForTotal>();
  for (const row of priceRows) {
    if (!isPriceHistory(row)) return invalidSaleDetails();
    prices.push(row);
    if (!latestPriceByProduct.has(row.prodcode)) {
      latestPriceByProduct.set(row.prodcode, row);
    }
  }

  const activeDetails = details.filter((detail) => !detail.is_deleted);
  const saleTotal =
    calculateSalesTotals([saleResult.data], activeDetails, prices).get(transno) ?? null;
  const saleDetails = details.map((detail) => {
    const product = productsByCode.get(detail.prodcode)!;
    const price = latestPriceByProduct.get(detail.prodcode);
    return {
      product_id: detail.prodcode,
      product_name: product.description,
      unit: product.unit,
      quantity: String(detail.quantity),
      unit_price:
        price?.unitprice === null || price === undefined
          ? null
          : String(price.unitprice),
      price_effective_date: price?.effdate ?? null,
      line_amount: calculateSalesLineAmount(
        detail.quantity,
        price?.unitprice ?? null
      ),
      status: detail.is_deleted ? "Inactive" : "Active",
      ...(canViewInactive ? { stamp: detail.stamp ?? "" } : {}),
      product_active: !product.is_deleted,
    };
  });
  const productOptions = activeProducts.map((product) => {
    const price = latestPriceByProduct.get(product.prodcode);
    return {
      product_id: product.prodcode,
      product_name: product.description ?? "",
      unit: product.unit,
      unit_price:
        price?.unitprice === null || price === undefined
          ? null
          : String(price.unitprice),
      price_effective_date: price?.effdate ?? null,
    };
  });

  return NextResponse.json(
    {
      sale: {
        trans_no: transno,
        sales_date: saleResult.data.salesdate,
        status: saleResult.data.is_deleted ? "Inactive" : "Active",
      },
      details: saleDetails,
      products: productOptions,
      total: saleTotal,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(
  request: Request,
  context: SaleDetailContext
) {
  const authorization = await requireRight("SALES", "ADD_SALE_DETAIL");
  if (authorization.status !== "ok") {
    return salesDetailAuthorizationError(authorization);
  }

  const transno = await transactionNumber(context);
  if (!transno) {
    return NextResponse.json(
      { error: "Enter a valid Sales transaction number." },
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
    "ADD",
    transno,
    null,
    parsed.input.product_id,
    parsed.input.quantity
  );
}
