export const TOP_REPORT_MAX_N = 100;
export const TOP_REPORT_DEFAULT_N = 10;

export const TOP_REPORT_COLUMNS = {
  "top-customers": ["Rank", "Cust No", "Customer Name", "Total Sales"],
  "top-products": ["Rank", "Prod Code", "Description", "Qty Sold", "Sales Amount"],
  "top-sales": ["Rank", "Trans No", "Date", "Customer", "Employee", "Total"],
};

function isValidReportDate(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12) return false;
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const daysInMonth = [
    31, leapYear ? 29 : 28, 31, 30, 31, 30,
    31, 31, 30, 31, 30, 31,
  ][month - 1];
  return day >= 1 && day <= daysInMonth;
}

/**
 * @param {{from?: unknown, to?: unknown, topN?: unknown}} value
 */
export function validateTopReportFilters(value) {
  const from = value.from === null || value.from === undefined || value.from === ""
    ? null
    : value.from;
  const to = value.to === null || value.to === undefined || value.to === ""
    ? null
    : value.to;
  if (from !== null && (typeof from !== "string" || !isValidReportDate(from))) {
    return { filters: null, error: "Enter a valid From date." };
  }
  if (to !== null && (typeof to !== "string" || !isValidReportDate(to))) {
    return { filters: null, error: "Enter a valid To date." };
  }
  if (from !== null && to !== null && from > to) {
    return { filters: null, error: "From date must be on or before To date." };
  }
  const topNValue = value.topN === null || value.topN === undefined
    ? String(TOP_REPORT_DEFAULT_N)
    : value.topN;
  if (
    typeof topNValue !== "string" ||
    !/^[1-9]\d*$/.test(topNValue) ||
    !Number.isSafeInteger(Number(topNValue)) ||
    Number(topNValue) > TOP_REPORT_MAX_N
  ) {
    return {
      filters: null,
      error: `Top N must be a whole number between 1 and ${TOP_REPORT_MAX_N}.`,
    };
  }
  return {
    filters: {
      from,
      to,
      topN: Number(topNValue),
    },
    error: null,
  };
}

export function getLatestApplicablePrices(rows, asOfDate) {
  const prices = new Map();
  for (const row of rows) {
    if (row.effdate > asOfDate) continue;
    const current = prices.get(row.prodcode);
    if (!current || row.effdate > current.effectiveDate) {
      prices.set(row.prodcode, {
        effectiveDate: row.effdate,
        unitPrice: row.unitprice === null ? null : String(row.unitprice),
      });
    }
  }
  return new Map(
    [...prices].map(([productCode, price]) => [productCode, price.unitPrice])
  );
}

export function isActiveNotSeparated(employee) {
  return employee.status === "Active" &&
    employee.is_deleted === false &&
    employee.sepdate === null;
}

export function getEmployeeReportStatus(status, isDeleted) {
  return isDeleted || status === "Inactive" ? "Inactive" : "Active";
}

export function formatReportDate(value) {
  if (value === null || value === "") return "—";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : value;
}

export function formatEmployeeOption(employee) {
  const name = [employee.firstname, employee.lastname]
    .filter((part) => typeof part === "string" && part.trim())
    .map((part) => part.trim())
    .join(" ");
  return name ? `${employee.empno} — ${name}` : employee.empno;
}
