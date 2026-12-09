export type SaleListItem = {
  trans_no: string;
  sales_date: string | null;
  customer_id: string | null;
  customer_name: string;
  employee_id: string | null;
  employee_name: string;
  total: string | null;
  status?: "Active" | "Inactive";
  stamp?: string;
};

export type SalesListColumn = {
  key: keyof SaleListItem | "actions";
  label: string;
};

export type SalesStatusFilter = "active" | "inactive" | "all";
export type SalesRole = "User" | "Admin" | "Superadmin";

export const SALES_LIST_COLUMNS: readonly SalesListColumn[] = [
  { key: "trans_no", label: "Trans No" },
  { key: "sales_date", label: "Sales Date" },
  { key: "customer_name", label: "Customer" },
  { key: "employee_name", label: "Employee" },
  { key: "total", label: "Total" },
  { key: "actions", label: "Actions" },
];

export function getSalesListColumns(role: SalesRole): SalesListColumn[] {
  const columns = [...SALES_LIST_COLUMNS];
  if (role === "Admin" || role === "Superadmin") {
    columns.splice(columns.length - 1, 0, { key: "stamp", label: "Stamp" });
  }
  return columns;
}

export type SaleTotalHeader = {
  transno: string;
  salesdate: string | null;
};

export type SaleDetailForTotal = {
  transno: string;
  prodcode: string;
  quantity: number | string | null;
};

export type PriceHistoryForTotal = {
  prodcode: string;
  effdate: string;
  unitprice: number | string | null;
};

function decimalToHundredths(value: number | string | null): bigint | null {
  if (value === null || (typeof value === "number" && !Number.isFinite(value))) {
    return null;
  }
  const text = String(value);
  const match = text.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;

  const whole = BigInt(match[1]);
  const fraction = BigInt((match[2] ?? "").padEnd(2, "0") || "0");
  return whole * BigInt(100) + fraction;
}

function formatHundredths(value: bigint) {
  const whole = value / BigInt(100);
  const fraction = String(value % BigInt(100)).padStart(2, "0");
  return `${whole}.${fraction}`;
}

export function calculateSalesTotals(
  sales: readonly SaleTotalHeader[],
  details: readonly SaleDetailForTotal[],
  prices: readonly PriceHistoryForTotal[]
) {
  const detailsBySale = new Map<string, SaleDetailForTotal[]>();
  for (const detail of details) {
    const saleDetails = detailsBySale.get(detail.transno) ?? [];
    saleDetails.push(detail);
    detailsBySale.set(detail.transno, saleDetails);
  }

  const pricesByProduct = new Map<string, PriceHistoryForTotal[]>();
  for (const price of prices) {
    const productPrices = pricesByProduct.get(price.prodcode) ?? [];
    productPrices.push(price);
    pricesByProduct.set(price.prodcode, productPrices);
  }
  for (const productPrices of pricesByProduct.values()) {
    productPrices.sort((left, right) => right.effdate.localeCompare(left.effdate));
  }

  const totals = new Map<string, string | null>();
  for (const sale of sales) {
    const saleDetails = detailsBySale.get(sale.transno) ?? [];
    if (saleDetails.length === 0) {
      totals.set(sale.transno, "0.00");
      continue;
    }

    let totalInTenThousandths = BigInt(0);
    let unresolved = !sale.salesdate;
    for (const detail of saleDetails) {
      const quantity = decimalToHundredths(detail.quantity);
      const applicablePrice = sale.salesdate
        ? pricesByProduct.get(detail.prodcode)?.find(
            (price) => price.effdate <= sale.salesdate!
          )
        : undefined;
      const unitPrice = decimalToHundredths(applicablePrice?.unitprice ?? null);
      if (quantity === null || unitPrice === null) {
        unresolved = true;
        break;
      }
      totalInTenThousandths += quantity * unitPrice;
    }

    if (unresolved) {
      totals.set(sale.transno, null);
      continue;
    }

    const roundedHundredths =
      (totalInTenThousandths + BigInt(50)) / BigInt(100);
    totals.set(sale.transno, formatHundredths(roundedHundredths));
  }

  return totals;
}

export function filterSales<T extends SaleListItem>(
  sales: readonly T[],
  search: string
): T[] {
  const keyword = search.trim().toLocaleLowerCase();
  if (!keyword) return [...sales];

  return sales.filter((sale) =>
    [
      sale.trans_no,
      sale.sales_date ?? "",
      sale.customer_id ?? "",
      sale.customer_name,
      sale.employee_id ?? "",
      sale.employee_name,
    ].some((value) => value.toLocaleLowerCase().includes(keyword))
  );
}

export function getSalesStatusCounts(sales: readonly SaleListItem[]) {
  const active = sales.filter((sale) => sale.status === "Active").length;
  const inactive = sales.filter((sale) => sale.status === "Inactive").length;
  return { active, inactive, all: sales.length };
}

export function filterSalesByStatus<T extends SaleListItem>(
  sales: readonly T[],
  status: SalesStatusFilter
): T[] {
  return status === "all"
    ? [...sales]
    : sales.filter((sale) => sale.status === (
        status === "active" ? "Active" : "Inactive"
      ));
}
