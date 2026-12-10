export const AUDIT_LOG_PAGE_SIZE = 50;

const AUDIT_LOG_FILTER_LIMITS = {
  actor: 320,
  tableName: 255,
  action: 100,
};

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateOnly(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    return false;
  }
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value;
}

function readFilter(searchParams, key, maxLength) {
  const value = searchParams.get(key)?.trim() ?? "";
  if (!value) return { value: null };
  if (value.length > maxLength || /[\u0000-\u001f\u007f]/.test(value)) {
    return { error: `The ${key} filter is invalid.` };
  }
  return { value };
}

export function parseAuditLogQuery(searchParams) {
  const startDate = searchParams.get("startDate")?.trim() ?? "";
  const endDate = searchParams.get("endDate")?.trim() ?? "";
  const pageValue = searchParams.get("page") ?? "1";
  const page = Number(pageValue);

  if (
    (startDate && !isDateOnly(startDate)) ||
    (endDate && !isDateOnly(endDate))
  ) {
    return { error: "Enter valid dates for the audit-log range." };
  }
  if (startDate && endDate && startDate > endDate) {
    return { error: "The start date must not follow the end date." };
  }
  if (!/^[1-9]\d*$/.test(pageValue) || !Number.isSafeInteger(page)) {
    return { error: "The audit-log page is invalid." };
  }

  const actor = readFilter(searchParams, "actor", AUDIT_LOG_FILTER_LIMITS.actor);
  const tableName = readFilter(
    searchParams,
    "table",
    AUDIT_LOG_FILTER_LIMITS.tableName
  );
  const action = readFilter(
    searchParams,
    "action",
    AUDIT_LOG_FILTER_LIMITS.action
  );
  const invalidFilter = [actor, tableName, action].find((filter) => filter.error);
  if (invalidFilter) return { error: invalidFilter.error };

  return {
    filters: {
      startDate: startDate || null,
      endDate: endDate || null,
      actor: actor.value,
      tableName: tableName.value,
      action: action.value,
    },
    page,
  };
}

function normalizeAuditIdentifier(value) {
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? String(value) : null;
  }
  if (typeof value !== "string" || !/^[1-9]\d{0,18}$/.test(value)) {
    return null;
  }
  try {
    return BigInt(value) <= 9223372036854775807n ? value : null;
  } catch {
    return null;
  }
}

function nullableString(value) {
  return typeof value === "string" || value === null;
}

export function normalizeAuditLogRows(value) {
  if (!Array.isArray(value)) return null;
  const rows = [];

  for (const row of value) {
    if (
      !isRecord(row) ||
      typeof row.occurred_at !== "string" ||
      !Number.isFinite(Date.parse(row.occurred_at)) ||
      typeof row.table_name !== "string" ||
      typeof row.action !== "string" ||
      !nullableString(row.actor) ||
      !nullableString(row.record_key)
    ) {
      return null;
    }

    const auditIdentifier = normalizeAuditIdentifier(row.audit_identifier);
    if (!auditIdentifier) return null;

    rows.push({
      audit_identifier: auditIdentifier,
      occurred_at: row.occurred_at,
      table_name: row.table_name,
      action: row.action,
      actor: row.actor,
      record_key: row.record_key,
    });
  }

  return rows;
}

export function paginateAuditLogRows(rows, requestedPage) {
  const total = rows.length;
  const totalPages = Math.ceil(total / AUDIT_LOG_PAGE_SIZE);
  const page = Math.min(requestedPage, totalPages || 1);
  const offset = (page - 1) * AUDIT_LOG_PAGE_SIZE;

  return {
    entries: rows.slice(offset, offset + AUDIT_LOG_PAGE_SIZE),
    page,
    pageSize: AUDIT_LOG_PAGE_SIZE,
    total,
    totalPages,
  };
}
