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
