export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normalizeJobHistoryCode(
  value: unknown,
  maxLength = 5
): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim();
  if (
    !code ||
    Array.from(code).length > maxLength ||
    /[\u0000-\u001f\u007f]/.test(code)
  ) {
    return null;
  }
  return code;
}

export function isJobHistoryDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function parseJobHistorySalary(value: unknown): string | null {
  const raw =
    typeof value === "string" || typeof value === "number"
      ? String(value).trim()
      : "";
  if (!/^(?:\d{1,8}(?:\.\d{1,2})?|\.\d{1,2})$/.test(raw)) return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount) || amount > 99999999.99) return null;
  return amount.toFixed(2);
}
