import "server-only";

import type { createSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  calculateSalesTotals,
  type PriceHistoryForTotal,
  type SaleDetailForTotal,
  type SaleTotalHeader,
} from "@/lib/sales-list";
import { calculateSalesLineAmount } from "@/lib/sales-details";

export type TopReportSlug = "top-customers" | "top-products" | "top-sales";
export type TopReportFilters = {
  from: string | null;
  to: string | null;
  topN: number;
};

type AdminClient = ReturnType<typeof createSupabaseAdminClient>;
type SaleHeader = SaleTotalHeader & {
  custno: string | null;
  empno: string | null;
};
type SaleDetail = Omit<SaleDetailForTotal, "quantity"> & {
  quantity: number | string;
};
type CustomerRow = { custno: string; custname: string | null };
type EmployeeRow = {
  empno: string;
  firstname: string | null;
  lastname: string | null;
};
type ProductRow = { prodcode: string; description: string | null };
type DatabaseError = { code?: string };
type PagedQuery = {
  range(
    from: number,
    to: number
  ): PromiseLike<{ data: unknown[] | null; error: DatabaseError | null }>;
};

const QUERY_PAGE_SIZE = 1000;
const IN_FILTER_CHUNK_SIZE = 100;

export class TopReportDataError extends Error {
  readonly code: string;

  constructor(code: string, message = code) {
    super(message);
    this.name = "TopReportDataError";
    this.code = code;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown): value is string | null {
  return typeof value === "string" || value === null;
}

function isValidDate(value: unknown): value is string {
  return typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function isDecimal(value: unknown): value is number | string {
  return (typeof value === "number" && Number.isFinite(value) && value >= 0) ||
    (typeof value === "string" && /^\d+(?:\.\d{1,2})?$/.test(value));
}

function isSaleHeader(value: unknown): value is SaleHeader {
  return isRecord(value) &&
    typeof value.transno === "string" &&
    isValidDate(value.salesdate) &&
    isNullableString(value.custno) &&
    isNullableString(value.empno);
}

function isSaleDetail(value: unknown): value is SaleDetail {
  return isRecord(value) &&
    typeof value.transno === "string" &&
    typeof value.prodcode === "string" &&
    isDecimal(value.quantity) &&
    Number(value.quantity) > 0;
}

function isPriceHistory(value: unknown): value is PriceHistoryForTotal {
  return isRecord(value) &&
    typeof value.prodcode === "string" &&
    isValidDate(value.effdate) &&
    (value.unitprice === null || isDecimal(value.unitprice));
}

function isCustomer(value: unknown): value is CustomerRow {
  return isRecord(value) &&
    typeof value.custno === "string" &&
    isNullableString(value.custname);
}

function isEmployee(value: unknown): value is EmployeeRow {
  return isRecord(value) &&
    typeof value.empno === "string" &&
    isNullableString(value.firstname) &&
    isNullableString(value.lastname);
}

function isProduct(value: unknown): value is ProductRow {
  return isRecord(value) &&
    typeof value.prodcode === "string" &&
    isNullableString(value.description);
}

async function readAll(query: PagedQuery): Promise<unknown[]> {
  const rows: unknown[] = [];
  for (let offset = 0; ; offset += QUERY_PAGE_SIZE) {
    const result = await query.range(offset, offset + QUERY_PAGE_SIZE - 1);
    if (result.error) throw result.error;
    if (!Array.isArray(result.data)) {
      throw new TopReportDataError("invalid_result");
    }
    rows.push(...result.data);
    if (result.data.length < QUERY_PAGE_SIZE) return rows;
  }
}

function chunk(values: string[]) {
  const chunks: string[][] = [];
  for (let index = 0; index < values.length; index += IN_FILTER_CHUNK_SIZE) {
    chunks.push(values.slice(index, index + IN_FILTER_CHUNK_SIZE));
  }
  return chunks;
}

async function readByIds(
  admin: AdminClient,
  table: string,
  columns: string,
  key: string,
  values: string[]
) {
  const rows: unknown[] = [];
  for (const valuesChunk of chunk(values)) {
    const query = admin.from(table).select(columns)
      .in(key, valuesChunk)
      .order(key, { ascending: true });
    rows.push(...await readAll(query));
  }
  return rows;
}

async function readPrices(
  admin: AdminClient,
  productCodes: string[],
  toDate: string | null
) {
  const rows: unknown[] = [];
  for (const productCodesChunk of chunk(productCodes)) {
    const query = admin.from("pricehist_active")
      .select("prodcode,effdate,unitprice")
      .in("prodcode", productCodesChunk);
    if (toDate) query.lte("effdate", toDate);
    query.order("effdate", { ascending: false });
    rows.push(...await readAll(query));
  }
  return rows;
}

function requireRows<T>(
  rows: unknown[],
  isExpectedRow: (value: unknown) => value is T,
  entity: string
): T[] {
  if (!rows.every(isExpectedRow)) {
    throw new TopReportDataError(`invalid_${entity}`);
  }
  return rows;
}

function decimalToHundredths(value: number | string) {
  const match = String(value).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) throw new TopReportDataError("invalid_result");
  return BigInt(match[1]) * BigInt(100) +
    BigInt((match[2] ?? "").padEnd(2, "0") || "0");
}

function parseCents(value: string | null) {
  if (value === null) {
    throw new TopReportDataError(
      "unresolved_historical_price",
      "A historical price is unavailable for one or more active Sale Details in this date range. No report was generated."
    );
  }
  const match = /^(\d+)\.(\d{2})$/.exec(value);
  if (!match) throw new TopReportDataError("invalid_result");
  return BigInt(match[1]) * BigInt(100) + BigInt(match[2]);
}

function formatHundredths(value: bigint) {
  const hundred = BigInt(100);
  return `${value / hundred}.${String(value % hundred).padStart(2, "0")}`;
}

function compareText(left: string, right: string) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function rankByAmount<T extends { amount: bigint; key: string }>(
  rows: T[],
  topN: number
) {
  return rows.sort((left, right) =>
    left.amount === right.amount
      ? compareText(left.key, right.key)
      : left.amount > right.amount ? -1 : 1
  ).slice(0, topN);
}

export async function getTopReportData(
  admin: AdminClient,
  report: TopReportSlug,
  filters: TopReportFilters
) {
  const salesQuery = admin.from("sales_active")
    .select("transno,salesdate,custno,empno");
  if (filters.from) salesQuery.gte("salesdate", filters.from);
  if (filters.to) salesQuery.lte("salesdate", filters.to);
  const rawSales = await readAll(
    salesQuery.order("transno", { ascending: true })
  );
  const sales = requireRows(rawSales, isSaleHeader, "sales");
  if (sales.length === 0) {
    return report === "top-customers"
      ? { customers: [] }
      : report === "top-products"
        ? { top_products: [] }
        : { top_sales: [] };
  }

  const saleNumbers = sales.map((sale) => sale.transno);
  const rawDetails = await readByIds(
    admin,
    "salesdetail_active",
    "transno,prodcode,quantity",
    "transno",
    saleNumbers
  );
  const details = requireRows(rawDetails, isSaleDetail, "sales_details");
  const productCodes = [...new Set(details.map((detail) => detail.prodcode))];
  const customerNumbers = [...new Set(
    sales.flatMap((sale) => sale.custno ? [sale.custno] : [])
  )];
  const employeeNumbers = [...new Set(
    sales.flatMap((sale) => sale.empno ? [sale.empno] : [])
  )];

  const [rawPrices, rawCustomers, rawEmployees, rawProducts] = await Promise.all([
    productCodes.length ? readPrices(admin, productCodes, filters.to) : Promise.resolve([]),
    report !== "top-products"
      ? readByIds(admin, "customer", "custno,custname", "custno", customerNumbers)
      : Promise.resolve([]),
    report === "top-sales"
      ? readByIds(admin, "employee", "empno,firstname,lastname", "empno", employeeNumbers)
      : Promise.resolve([]),
    report === "top-products"
      ? readByIds(admin, "product", "prodcode,description", "prodcode", productCodes)
      : Promise.resolve([]),
  ]);
  const prices = requireRows(rawPrices, isPriceHistory, "price_history");
  const customers = requireRows(rawCustomers, isCustomer, "customers");
  const employees = requireRows(rawEmployees, isEmployee, "employees");
  const products = requireRows(rawProducts, isProduct, "products");

  const customerByNumber = new Map(customers.map((row) => [row.custno, row]));
  const employeeByNumber = new Map(employees.map((row) => [row.empno, row]));
  const productByCode = new Map(products.map((row) => [row.prodcode, row]));
  for (const sale of sales) {
    if (
      report !== "top-products" &&
      sale.custno &&
      !customerByNumber.has(sale.custno)
    ) {
      throw new TopReportDataError("invalid_result");
    }
    if (
      report === "top-sales" &&
      sale.empno &&
      !employeeByNumber.has(sale.empno)
    ) {
      throw new TopReportDataError("invalid_result");
    }
  }
  if (report === "top-products") {
    for (const detail of details) {
      if (!productByCode.has(detail.prodcode)) {
        throw new TopReportDataError("invalid_result");
      }
    }
  }

  const totals = calculateSalesTotals(sales, details, prices);
  const saleCents = new Map(
    sales.map((sale) => [sale.transno, parseCents(totals.get(sale.transno) ?? null)])
  );

  if (report === "top-customers") {
    const totalsByCustomer = new Map<string, bigint>();
    for (const sale of sales) {
      if (!sale.custno) continue;
      const current = totalsByCustomer.get(sale.custno) ?? BigInt(0);
      totalsByCustomer.set(sale.custno, current + saleCents.get(sale.transno)!);
    }
    const rows = [...totalsByCustomer].map(([custno, amount]) => ({
      key: custno,
      amount,
      customer: customerByNumber.get(custno)!,
    }));
    return {
      customers: rankByAmount(rows, filters.topN).map((row, index) => ({
        rank: index + 1,
        cust_no: row.key,
        customer_name: row.customer.custname ?? "",
        total_sales: formatHundredths(row.amount),
      })),
    };
  }

  if (report === "top-sales") {
    const rows = sales.map((sale) => {
      const employee = sale.empno ? employeeByNumber.get(sale.empno) : null;
      const customer = sale.custno ? customerByNumber.get(sale.custno) : null;
      return {
        key: sale.transno,
        amount: saleCents.get(sale.transno)!,
        date: sale.salesdate,
        customer: customer?.custname ?? null,
        employee: employee
          ? [employee.firstname, employee.lastname].filter(Boolean).join(" ")
          : null,
      };
    });
    return {
      top_sales: rankByAmount(rows, filters.topN).map((row, index) => ({
        rank: index + 1,
        trans_no: row.key,
        date: row.date,
        customer: row.customer,
        employee: row.employee,
        total: formatHundredths(row.amount),
      })),
    };
  }

  const salesByNumber = new Map(sales.map((sale) => [sale.transno, sale]));
  const pricesByProduct = new Map<string, PriceHistoryForTotal[]>();
  for (const price of prices) {
    const history = pricesByProduct.get(price.prodcode) ?? [];
    history.push(price);
    pricesByProduct.set(price.prodcode, history);
  }
  for (const history of pricesByProduct.values()) {
    history.sort((left, right) => compareText(right.effdate, left.effdate));
  }
  const productTotals = new Map<string, {
    quantity: bigint;
    amount: bigint;
  }>();
  for (const detail of details) {
    const sale = salesByNumber.get(detail.transno);
    if (!sale) throw new TopReportDataError("invalid_result");
    const price = pricesByProduct.get(detail.prodcode)
      ?.find((entry) => entry.effdate <= sale.salesdate!);
    const lineAmount = calculateSalesLineAmount(
      detail.quantity,
      price?.unitprice ?? null
    );
    if (lineAmount === null) {
      throw new TopReportDataError(
        "unresolved_historical_price",
        "A historical price is unavailable for one or more active Sale Details in this date range. No report was generated."
      );
    }
    const current = productTotals.get(detail.prodcode) ?? {
      quantity: BigInt(0),
      amount: BigInt(0),
    };
    current.quantity += decimalToHundredths(detail.quantity);
    current.amount += parseCents(lineAmount);
    productTotals.set(detail.prodcode, current);
  }

  const productRows = [...productTotals].map(([prodcode, total]) => {
    const product = productByCode.get(prodcode)!;
    return {
      key: prodcode,
      amount: total.amount,
      description: product.description,
      quantity: formatHundredths(total.quantity),
    };
  });
  return {
    top_products: rankByAmount(productRows, filters.topN).map((row, index) => ({
      rank: index + 1,
      prod_code: row.key,
      description: row.description,
      qty_sold: row.quantity,
      sales_amount: formatHundredths(row.amount),
    })),
  };
}
