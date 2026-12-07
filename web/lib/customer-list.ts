export type CustomerStatusFilter = "active" | "inactive" | "all";
export type CustomerDeletionFilter = "active" | "inactive" | "all";

export type CustomerListItem = {
  customer_id: string;
  customer_name: string;
  customer_address?: string | null;
  terms?: string | null;
  status?: string;
  is_deleted?: boolean;
};

export function getCustomerStatusCounts(customers: readonly CustomerListItem[]) {
  const active = customers.filter((customer) => customer.status === "Active").length;
  const inactive = customers.filter((customer) => customer.status === "Inactive").length;

  return { active, inactive, all: customers.length };
}

export function filterCustomers<T extends CustomerListItem>(
  customers: readonly T[],
  status: CustomerStatusFilter,
  search: string,
  deletion: CustomerDeletionFilter = "active"
): T[] {
  const keyword = search.trim().toLocaleLowerCase();

  return customers.filter((customer) => {
    const matchesStatus =
      status === "all" ||
      (customer.status === undefined
        ? status === "active"
        : customer.status.toLocaleLowerCase() === status);
    const matchesDeletion =
      deletion === "all" ||
      (deletion === "inactive"
        ? customer.is_deleted === true
        : customer.is_deleted !== true);
    const matchesSearch =
      !keyword ||
      customer.customer_id.toLocaleLowerCase().includes(keyword) ||
      customer.customer_name.toLocaleLowerCase().includes(keyword) ||
      (customer.customer_address ?? "").toLocaleLowerCase().includes(keyword) ||
      (customer.terms ?? "").toLocaleLowerCase().includes(keyword);

    return matchesDeletion && matchesStatus && matchesSearch;
  });
}
