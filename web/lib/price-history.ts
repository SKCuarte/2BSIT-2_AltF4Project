export type PriceHistoryInput = {
  effdate: string;
  unitprice: string;
};

export type PriceHistoryFieldErrors = Partial<
  Record<keyof PriceHistoryInput, string>
>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseEffectiveDate(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
    return null;
  }

  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
    ? value
    : null;
}

export function parseUnitPrice(value: unknown): string | null {
  const text = typeof value === "number" && Number.isFinite(value)
    ? String(value)
    : typeof value === "string"
      ? value.trim()
      : null;
  if (text === null) return null;
  const match = text.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;

  const integerPart = match[1].replace(/^0+(?=\d)/, "");
  const decimalPart = match[2] ?? "";
  if (integerPart.length > 8 || (!/[1-9]/.test(integerPart + decimalPart))) {
    return null;
  }

  return `${integerPart}.${decimalPart.padEnd(2, "0")}`;
}

export function parsePriceHistoryInput(
  value: unknown
): {
  input: PriceHistoryInput | null;
  fieldErrors: PriceHistoryFieldErrors;
} {
  const fieldErrors: PriceHistoryFieldErrors = {};
  const allowed = new Set(["effdate", "unitprice"]);

  if (
    !isRecord(value) ||
    Object.keys(value).some((field) => !allowed.has(field))
  ) {
    return { input: null, fieldErrors };
  }

  const effdate = parseEffectiveDate(value.effdate);
  const unitprice = parseUnitPrice(value.unitprice);

  if (!effdate) {
    fieldErrors.effdate = "Enter a valid Effective Date.";
  }
  if (!unitprice) {
    fieldErrors.unitprice =
      "Unit Price must be greater than 0 and have no more than 2 decimal places.";
  }

  if (!effdate || !unitprice) {
    return { input: null, fieldErrors };
  }
  return { input: { effdate, unitprice }, fieldErrors };
}
