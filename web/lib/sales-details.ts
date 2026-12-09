export type SaleDetailInput = {
  product_id: string;
  quantity: string;
};

export type SaleDetailFieldErrors = Partial<
  Record<keyof SaleDetailInput, string>
>;
export type SaleDetailStatusFilter = "active" | "inactive" | "all";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseDecimalHundredths(value: number | string | null): bigint | null {
  if (value === null || (typeof value === "number" && !Number.isFinite(value))) {
    return null;
  }

  const match = String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;

  const integer = match[1].replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").padEnd(2, "0");
  if (integer.length > 8) return null;

  return BigInt(integer) * BigInt(100) + BigInt(fraction || "0");
}

function formatHundredths(value: bigint) {
  const hundred = BigInt(100);
  return `${value / hundred}.${String(value % hundred).padStart(2, "0")}`;
}

export function parseSaleDetailQuantity(value: unknown): string | null {
  if (typeof value !== "string") return null;

  const match = value.trim().match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;

  const integer = match[1].replace(/^0+(?=\d)/, "");
  const fraction = (match[2] ?? "").padEnd(2, "0");
  if (
    integer.length > 8 ||
    !/[1-9]/.test(integer + fraction)
  ) {
    return null;
  }

  return `${integer}.${fraction}`;
}

export function parseSaleDetailInput(value: unknown): {
  input: SaleDetailInput | null;
  fieldErrors: SaleDetailFieldErrors;
} {
  const fieldErrors: SaleDetailFieldErrors = {};
  const allowedFields = new Set(["product_id", "quantity"]);

  if (
    !isRecord(value) ||
    Object.keys(value).some((field) => !allowedFields.has(field))
  ) {
    return { input: null, fieldErrors };
  }

  const rawProductId = value.product_id;
  const productId =
    typeof rawProductId === "string" ? rawProductId.trim() : "";
  if (
    !productId ||
    Array.from(productId).length > 6 ||
    productId.includes("\u0000")
  ) {
    fieldErrors.product_id = "Select a valid Product.";
  }

  const quantity = parseSaleDetailQuantity(value.quantity);
  if (!quantity) {
    fieldErrors.quantity =
      "Quantity must be greater than 0 and have no more than 2 decimal places.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { input: null, fieldErrors };
  }

  return {
    input: { product_id: productId, quantity: quantity! },
    fieldErrors,
  };
}

export function calculateSalesLineAmount(
  quantity: number | string | null,
  unitPrice: number | string | null
): string | null {
  const quantityHundredths = parseDecimalHundredths(quantity);
  const priceHundredths = parseDecimalHundredths(unitPrice);
  if (quantityHundredths === null || priceHundredths === null) return null;

  return formatHundredths(
    (quantityHundredths * priceHundredths + BigInt(50)) / BigInt(100)
  );
}

export function getSaleDetailStatusCounts(
  details: readonly { status: "Active" | "Inactive" }[]
) {
  const active = details.filter((detail) => detail.status === "Active").length;
  const inactive = details.filter((detail) => detail.status === "Inactive").length;
  return { active, inactive, all: details.length };
}

export function filterSaleDetailsByStatus<T extends {
  status: "Active" | "Inactive";
}>(
  details: readonly T[],
  status: SaleDetailStatusFilter
): T[] {
  return status === "all"
    ? [...details]
    : details.filter((detail) => detail.status === (
        status === "active" ? "Active" : "Inactive"
      ));
}
