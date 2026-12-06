export type CustomerStatusFilter = "active" | "inactive" | "all";

export type CustomerListItem = {
  customer_id: string;
  customer_name: string;
  customer_address?: string | null;
  terms?: string | null;
  status?: string;
};

export function getCustomerStatusCounts(customers: readonly CustomerListItem[]) {
  const active = customers.filter((customer) => customer.status === "Active").length;
  const inactive = customers.filter((customer) => customer.status === "Inactive").length;

  return { active, inactive, all: customers.length };
}

export function filterCustomers<T extends CustomerListItem>(
  customers: readonly T[],
  status: CustomerStatusFilter,
  search: string
): T[] {
  const keyword = search.trim().toLocaleLowerCase();

  return customers.filter((customer) => {
    const matchesStatus =
      status === "all" ||
      (customer.status === undefined
        ? status === "active"
        : customer.status.toLocaleLowerCase() === status);
    const matchesSearch =
      !keyword ||
      customer.customer_id.toLocaleLowerCase().includes(keyword) ||
      customer.customer_name.toLocaleLowerCase().includes(keyword) ||
      (customer.customer_address ?? "").toLocaleLowerCase().includes(keyword) ||
      (customer.terms ?? "").toLocaleLowerCase().includes(keyword);

    return matchesStatus && matchesSearch;
  });
}
