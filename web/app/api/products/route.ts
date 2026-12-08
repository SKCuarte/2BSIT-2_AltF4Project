import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import { getManilaBusinessDate, PRODUCT_UNITS } from "@/lib/product-list";

const MAX_SEARCH_LENGTH = 100;
const PRODUCT_SEARCH_COLUMNS = ["prodcode", "description", "unit"] as const;
const MAX_PRODUCT_CODE_LENGTH = 6;
const MAX_DESCRIPTION_LENGTH = 30;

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

type ProductMutationInput = {
  product_code: string;
  description: string;
  unit: string;
};

type ProductFieldErrors = Partial<Record<keyof ProductMutationInput, string>>;

function characterLength(value: string) {
  return Array.from(value).length;
}

function parseProductMutation(value: unknown):
  | { input: ProductMutationInput; fieldErrors: ProductFieldErrors }
  | { input: null; fieldErrors: ProductFieldErrors } {
  const fieldErrors: ProductFieldErrors = {};
  const allowedFields = new Set(["product_code", "description", "unit"]);
  if (!isRecord(value) || Object.keys(value).some((field) => !allowedFields.has(field))) {
    return { input: null, fieldErrors };
  }

  const productCode =
    typeof value.product_code === "string" ? value.product_code.trim() : "";
  if (!productCode) {
    fieldErrors.product_code = "Product Code is required.";
  } else if (
    characterLength(productCode) > MAX_PRODUCT_CODE_LENGTH ||
    productCode.includes("\u0000")
  ) {
    fieldErrors.product_code =
      `Product Code must be ${MAX_PRODUCT_CODE_LENGTH} characters or fewer.`;
  }

  const description =
    typeof value.description === "string" ? value.description.trim() : "";
  if (!description) {
    fieldErrors.description = "Description is required.";
  } else if (
    characterLength(description) > MAX_DESCRIPTION_LENGTH ||
    description.includes("\u0000")
  ) {
    fieldErrors.description =
      `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
  }

  const unit =
    typeof value.unit === "string" ? value.unit.trim() : "";
  if (!unit) {
    fieldErrors.unit = "Unit is required.";
  } else if (!PRODUCT_UNITS.includes(unit)) {
    fieldErrors.unit = "Select one of the allowed unit values.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { input: null, fieldErrors };
  }

  return {
    input: { product_code: productCode, description, unit },
    fieldErrors,
  };
}

function mutationAuthorizationError(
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
          ? "Sign in to change products."
          : status === 403
            ? "You do not have permission to change products."
            : "Product access is temporarily unavailable.",
    },
    { status }
  );
}

async function readMutationBody(request: Request) {
  try {
    return { body: await request.json(), error: null };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return { body: null, error: "Submit valid product data." };
    }
    throw error;
  }
}

function databaseMutationError(operation: "create" | "edit", code: string | undefined) {
  if (code === "23505") {
    return NextResponse.json(
      {
        error: "A product with this code already exists.",
        fieldErrors: {
          product_code: "This Product Code is already in use.",
        },
      },
      { status: 409 }
    );
  }
  if (code === "23514") {
    return NextResponse.json(
      { error: "Check the product fields and try again." },
      { status: 400 }
    );
  }
  if (code === "22001") {
    return NextResponse.json(
      { error: "One or more product fields exceed the allowed length." },
      { status: 400 }
    );
  }

  console.error(`Product ${operation} query failed:`, {
    code: code ?? "unknown",
  });
  return NextResponse.json(
    {
      error: `Unable to ${operation === "create" ? "add" : "save"} this product. Please try again.`,
    },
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
  const targetDate = getManilaBusinessDate();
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

export async function POST(request: Request) {
  const authorization = await requireRight("PRODUCT", "ADD");
  if (authorization.status !== "ok") {
    return mutationAuthorizationError(authorization);
  }

  const parsedBody = await readMutationBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 });
  }

  const parsed = parseProductMutation(parsedBody.body);
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the highlighted product fields.",
        fieldErrors: parsed.fieldErrors,
      },
      { status: 400 }
    );
  }

  const { admin, role, authUserId } = authorization;
  let existing;
  try {
    existing = await admin
      .from("product")
      .select("prodcode")
      .eq("prodcode", parsed.input.product_code)
      .maybeSingle();
  } catch {
    console.error("Product duplicate check failed.");
    return NextResponse.json(
      { error: "Unable to verify the Product Code. Please try again." },
      { status: 503 }
    );
  }

  if (existing.error) {
    console.error("Product duplicate check failed:", {
      code: existing.error.code ?? "unknown",
    });
    return NextResponse.json(
      { error: "Unable to verify the Product Code. Please try again." },
      { status: 503 }
    );
  }
  if (existing.data) {
    return NextResponse.json(
      {
        error: "A product with this code already exists.",
        fieldErrors: {
          product_code: "This Product Code is already in use.",
        },
      },
      { status: 409 }
    );
  }

  let result;
  try {
    result = await admin.rpc("manage_product", {
      p_action: "ADD",
      p_prodcode: parsed.input.product_code,
      p_description: parsed.input.description,
      p_unit: parsed.input.unit,
      p_actor_auth_user_id: authUserId,
    });
  } catch {
    console.error("Product create query failed.");
    return NextResponse.json(
      { error: "Unable to add this product. Please try again." },
      { status: 503 }
    );
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to change products." },
        { status: 403 }
      );
    }
    return databaseMutationError("create", result.error.code);
  }

  const product = projectProduct(result.data, role === "Admin" || role === "Superadmin");
  if (!product) {
    console.error("Product create query returned an invalid row.");
    return NextResponse.json(
      { error: "Unable to add this product. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ product }, { status: 201 });
}

export async function PUT(request: Request) {
  const authorization = await requireRight("PRODUCT", "EDIT");
  if (authorization.status !== "ok") {
    return mutationAuthorizationError(authorization);
  }

  const parsedBody = await readMutationBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 });
  }

  const parsed = parseProductMutation(parsedBody.body);
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the highlighted product fields.",
        fieldErrors: parsed.fieldErrors,
      },
      { status: 400 }
    );
  }

  const { admin, role, authUserId } = authorization;
  let result;
  try {
    result = await admin.rpc("manage_product", {
      p_action: "EDIT",
      p_prodcode: parsed.input.product_code,
      p_description: parsed.input.description,
      p_unit: parsed.input.unit,
      p_actor_auth_user_id: authUserId,
    });
  } catch {
    console.error("Product edit query failed.");
    return NextResponse.json(
      { error: "Unable to save this product. Please try again." },
      { status: 503 }
    );
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to change products." },
        { status: 403 }
      );
    }
    return databaseMutationError("edit", result.error.code);
  }
  if (!result.data) {
    return NextResponse.json(
      { error: "This active product could not be found. Refresh the list and try again." },
      { status: 404 }
    );
  }

  const product = projectProduct(result.data, role === "Admin" || role === "Superadmin");
  if (!product) {
    console.error("Product edit query returned an invalid row.");
    return NextResponse.json(
      { error: "Unable to save this product. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ product });
}
