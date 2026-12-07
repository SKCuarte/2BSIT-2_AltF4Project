import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

const MAX_SEARCH_LENGTH = 100;
const PRODUCT_SEARCH_COLUMNS = ["prodcode", "description", "unit"] as const;

type ProductListRow = {
  product_id: string;
  product_name: string | null;
  unit: string | null;
  unit_price: string | null;
  status?: string;
  stamp?: string;
};

type ProductQueryResult = {
  data: unknown[] | null;
  error: { code?: string } | null;
};

type PriceHistoryQueryResult = {
  data: unknown[] | null;
  error: { code?: string } | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function projectProduct(
  value: unknown,
  includeAdministrativeFields: boolean
): Omit<ProductListRow, "unit_price"> | null {
  if (
    !isRecord(value) ||
    typeof value.prodcode !== "string" ||
    (typeof value.description !== "string" && value.description !== null) ||
    (typeof value.unit !== "string" && value.unit !== null)
  ) {
    return null;
  }

  const product: Omit<ProductListRow, "unit_price"> = {
    product_id: value.prodcode,
    product_name: value.description,
    unit: value.unit,
  };

  if (!includeAdministrativeFields) {
    return product;
  }

  if (typeof value.is_deleted !== "boolean" ||
    (typeof value.stamp !== "string" && value.stamp !== null)) {
    return null;
  }

  product.status = value.is_deleted ? "Inactive" : "Active";
  product.stamp = value.stamp ?? "";
  return product;
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function invalidProductList() {
  return NextResponse.json(
    { error: "Unable to load products. Please try again." },
    { status: 503 }
  );
}

export async function GET(request: Request) {
  const authorization = await requireRight("PRODUCT");

  if (authorization.status !== "ok") {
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
            ? "Sign in to view products."
            : status === 403
              ? "You do not have access to product records."
              : "Product access is temporarily unavailable.",
      },
      { status }
    );
  }

  const { admin, role } = authorization;
  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";
  const params = new URL(request.url).searchParams;
  const statusFilter = (params.get("status") ?? "active").toLowerCase();

  if (!["active", "inactive", "all"].includes(statusFilter)) {
    return NextResponse.json(
      { error: "Select a valid product status filter." },
      { status: 400 }
    );
  }

  if (!canViewAdministrativeFields && statusFilter !== "active") {
    return NextResponse.json(
      { error: "Only administrators can view inactive or all products." },
      { status: 403 }
    );
  }

  const search = (params.get("search") ?? "").trim();
  if (
    search.length > MAX_SEARCH_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(search)
  ) {
    return NextResponse.json(
      { error: "Enter a valid product search." },
      { status: 400 }
    );
  }

  const databaseStatus =
    statusFilter === "active"
      ? false
      : statusFilter === "inactive"
        ? true
        : null;
  const searchPattern = `%${escapeLikePattern(search)}%`;
  const columns = canViewAdministrativeFields
    ? "prodcode,description,unit,is_deleted,stamp"
    : "prodcode,description,unit";

  async function productQuery(
    searchColumn?: "prodcode" | "description" | "unit"
  ): Promise<ProductQueryResult> {
    let query = admin.from("product").select(columns);

    if (databaseStatus !== null) {
      query = query.eq("is_deleted", databaseStatus);
    }

    if (search && searchColumn) {
      query = query.ilike(searchColumn, searchPattern);
    }

    const result = await query.order("prodcode", { ascending: true });

    return {
      data: Array.isArray(result.data) ? result.data : null,
      error: result.error ? { code: result.error.code } : null,
    };
  }

  let results: ProductQueryResult[];
  try {
    results = search
      ? await Promise.all(PRODUCT_SEARCH_COLUMNS.map(productQuery))
      : [await productQuery()];
  } catch {
    console.error("Product list query failed.");
    return invalidProductList();
  }

  const failedResult = results.find(
    (result) => result.error || !Array.isArray(result.data)
  );
  if (failedResult) {
    console.error("Product list query failed:", {
      code: failedResult.error?.code ?? "invalid_result",
    });
    return invalidProductList();
  }

  const products = new Map<string, Omit<ProductListRow, "unit_price">>();
  for (const result of results) {
    if (!Array.isArray(result.data)) {
      console.error("Product list query returned invalid data.");
      return invalidProductList();
    }

    for (const row of result.data) {
      const product = projectProduct(row, canViewAdministrativeFields);
      if (!product) {
        console.error("Product list query returned an invalid product row.");
        return invalidProductList();
      }
      products.set(product.product_id, product);
    }
  }

  const orderedProducts = [...products.values()].sort(
    (left, right) => left.product_id.localeCompare(right.product_id)
  );
  const targetDate = new Date().toISOString().slice(0, 10);
  const latestPrices = new Map<string, string>();

  if (orderedProducts.length > 0) {
    let historyResult: PriceHistoryQueryResult;
    try {
      const result = await admin
        .from("pricehist")
        .select("prodcode,effdate,unitprice,is_deleted")
        .in("prodcode", orderedProducts.map((product) => product.product_id))
        .eq("is_deleted", false)
        .lte("effdate", targetDate)
        .order("effdate", { ascending: false });

      historyResult = {
        data: Array.isArray(result.data) ? result.data : null,
        error: result.error ? { code: result.error.code } : null,
      };
    } catch {
      console.error("Product price history query failed.");
      return invalidProductList();
    }

    if (historyResult.error || !Array.isArray(historyResult.data)) {
      console.error("Product price history query failed:", {
        code: historyResult.error?.code ?? "invalid_result",
      });
      return invalidProductList();
    }

    for (const row of historyResult.data) {
      if (
        !isRecord(row) ||
        typeof row.prodcode !== "string" ||
        typeof row.effdate !== "string" ||
        (typeof row.unitprice !== "number" && typeof row.unitprice !== "string") ||
        !Number.isFinite(Number(row.unitprice))
      ) {
        console.error("Product price history query returned an invalid row.");
        return invalidProductList();
      }

      if (
        row.effdate <= targetDate &&
        !latestPrices.has(row.prodcode)
      ) {
        latestPrices.set(row.prodcode, String(row.unitprice));
      }
    }
  }

  const productsWithPrices: ProductListRow[] = orderedProducts.map((product) => ({
    ...product,
    unit_price: latestPrices.get(product.product_id) ?? null,
  }));

  return NextResponse.json(
    { products: productsWithPrices },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
