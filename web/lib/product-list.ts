export type ProductStatusFilter = "active" | "inactive" | "all";
export type ProductRole = "User" | "Admin" | "Superadmin";

export type ProductListItem = {
  product_id: string;
  product_name: string | null;
  unit: string | null;
  unit_price: string | null;
  status?: string;
  stamp?: string;
};

export type ProductListColumn = {
  key: keyof ProductListItem;
  label: string;
};

export const PRODUCT_UNITS: readonly string[] = [
  "pc",
  "ea",
  "mtr",
  "pkg",
  "ltr",
  "pcs",
  "pair",
  "can",
  "meter",
];

const usdFormatter = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const manilaDateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Manila",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function formatProductPrice(price: string | null): string {
  return price === null ? "—" : usdFormatter.format(Number(price));
}

export function getManilaBusinessDate(date = new Date()): string {
  const parts = manilaDateFormatter.formatToParts(date);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  if (!year || !month || !day) {
    throw new Error("Unable to determine the Manila business date.");
  }

  return `${year.padStart(4, "0")}-${month}-${day}`;
}

export function getProductColumns(role: ProductRole): ProductListColumn[] {
  const columns: ProductListColumn[] = [
    { key: "product_id", label: "PROD CODE" },
    { key: "product_name", label: "Description" },
    { key: "unit", label: "Unit" },
    { key: "unit_price", label: "Current Price" },
  ];

  if (role === "Admin" || role === "Superadmin") {
    columns.push(
      { key: "status", label: "Status" },
      { key: "stamp", label: "Stamp" }
    );
  }

  return columns;
}

export function getProductStatusCounts(products: readonly ProductListItem[]) {
  const active = products.filter((product) => product.status === "Active").length;
  const inactive = products.filter((product) => product.status === "Inactive").length;

  return { active, inactive, all: products.length };
}

export function filterProducts<T extends ProductListItem>(
  products: readonly T[],
  status: ProductStatusFilter,
  search: string
): T[] {
  const keyword = search.trim().toLocaleLowerCase();

  return products.filter((product) => {
    const matchesStatus =
      status === "all" ||
      (product.status === undefined
        ? status === "active"
        : product.status.toLocaleLowerCase() === status);
    const matchesSearch =
      !keyword ||
      product.product_id.toLocaleLowerCase().includes(keyword) ||
      (product.product_name ?? "").toLocaleLowerCase().includes(keyword) ||
      (product.unit ?? "").toLocaleLowerCase().includes(keyword);

    return matchesStatus && matchesSearch;
  });
}
