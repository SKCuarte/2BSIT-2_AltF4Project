
import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

const MAX_SEARCH_LENGTH = 100;

type CustomerListRow = {
  customer_id: string;
  customer_name: string;
  customer_address: string | null;
  terms: string | null;
  status?: string;
  stamp?: string;
};

type CustomerQueryResult = {
  data: unknown[] | null;
  error: { code?: string } | null;
};

function projectCustomer(
  value: unknown,
  includeAdministrativeFields: boolean
): CustomerListRow | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }

  if (
    !("custno" in value) ||
    typeof value.custno !== "string" ||
    !("custname" in value) ||
    (typeof value.custname !== "string" && value.custname !== null) ||
    !("address" in value) ||
    (typeof value.address !== "string" && value.address !== null) ||
    !("payterms" in value) ||
    (typeof value.payterms !== "string" && value.payterms !== null)
  ) {
    return null;
  }

  const customer: CustomerListRow = {
    customer_id: value.custno,
    customer_name: value.custname ?? "",
    customer_address: value.address,
    terms: value.payterms,
  };

  if (!includeAdministrativeFields) {
    return customer;
  }

  if (
    !("status" in value) ||
    (value.status !== "Active" && value.status !== "Inactive") ||
    !("stamp" in value) ||
    (typeof value.stamp !== "string" && value.stamp !== null)
  ) {
    return null;
  }

  customer.status = value.status;
  customer.stamp = value.stamp ?? "";

  return customer;
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function GET(request: Request) {
  const authorization = await requireRight("CUSTOMER");

  if (authorization.status !== "ok") {
    const status =
      authorization.status === "unauthenticated"
        ? 401
        : authorization.status === "unavailable"
          ? 503
          : 403;

    return NextResponse.json(
      {
        error:
          status === 401
            ? "Sign in to view customers."
            : status === 403
              ? "You do not have access to customer records."
              : "Customer access is temporarily unavailable.",
      },
      { status }
    );
  }

  const admin = authorization.admin;
  const role = authorization.role;
  const params = new URL(request.url).searchParams;

  const statusFilter = (params.get("status") ?? "active").toLowerCase();

  if (!["active", "inactive", "all"].includes(statusFilter)) {
    return NextResponse.json(
      { error: "Select a valid customer status filter." },
      { status: 400 }
    );
  }

  const search = (params.get("search") ?? "").trim();

  if (
    search.length > MAX_SEARCH_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(search)
  ) {
    return NextResponse.json(
      { error: "Enter a valid customer search." },
      { status: 400 }
    );
  }

  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";

  if (!canViewAdministrativeFields && statusFilter !== "active") {
    return NextResponse.json(
      {
        error:
          "Only administrators can view inactive or all customer records.",
      },
      { status: 403 }
    );
  }

  const databaseStatus =
    statusFilter === "active"
      ? "Active"
      : statusFilter === "inactive"
        ? "Inactive"
        : null;

  const searchPattern = `%${escapeLikePattern(search)}%`;

  const columns = canViewAdministrativeFields
    ? "custno,custname,address,payterms,status,stamp"
    : "custno,custname,address,payterms";

  async function customerQuery(
    searchColumn?: "custno" | "custname" | "address" | "payterms"
  ): Promise<CustomerQueryResult> {
    let query = admin
      .from("customer")
      .select(columns)
      .eq("is_deleted", false);

    if (databaseStatus) {
      query = query.eq("status", databaseStatus);
    }

    if (search && searchColumn) {
      query = query.ilike(searchColumn, searchPattern);
    }

    const result = await query.order("custno", { ascending: true });

    return {
      data: Array.isArray(result.data) ? result.data : null,
      error: result.error
        ? { code: result.error.code }
        : null,
    };
  }

  const results: CustomerQueryResult[] = search
    ? await Promise.all([
        customerQuery("custno"),
        customerQuery("custname"),
        customerQuery("address"),
        customerQuery("payterms"),
      ])
    : [await customerQuery()];

  const failedResult = results.find(
    (result) => result.error || !Array.isArray(result.data)
  );

  if (failedResult) {
    console.error("Customer list query failed:", {
      code: failedResult.error?.code ?? "invalid_result",
    });

    return NextResponse.json(
      { error: "Unable to load customers. Please try again." },
      { status: 503 }
    );
  }

  const customers = new Map<string, CustomerListRow>();

  for (const result of results) {
    if (!Array.isArray(result.data)) {
      console.error("Customer list query returned invalid data.");

      return NextResponse.json(
        { error: "Unable to load customers. Please try again." },
        { status: 503 }
      );
    }

    for (const row of result.data) {
      const customer = projectCustomer(
        row,
        canViewAdministrativeFields
      );

      if (!customer) {
        console.error("Customer list query returned an invalid customer row.");

        return NextResponse.json(
          { error: "Unable to load customers. Please try again." },
          { status: 503 }
        );
      }

      customers.set(customer.customer_id, customer);
    }
  }

  const orderedCustomers = [...customers.values()].sort(
    (left, right) => left.customer_id.localeCompare(right.customer_id)
  );

  return NextResponse.json(
    { customers: orderedCustomers },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
