
import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

const MAX_SEARCH_LENGTH = 100;
const MAX_CUSTOMER_NUMBER_LENGTH = 10;
const MAX_NEW_CUSTOMER_NUMBER_LENGTH = 5;
const MAX_CUSTOMER_NAME_LENGTH = 100;
const MAX_CUSTOMER_ADDRESS_LENGTH = 200;
const PAYMENT_TERMS = ["COD", "30D", "45D", "Net 30", "Net 45", "Prepaid", "Net 15"];

type CustomerListRow = {
  customer_id: string;
  customer_name: string;
  customer_address: string | null;
  terms: string | null;
  status?: string;
  stamp?: string;
  is_deleted?: boolean;
};

type CustomerQueryResult = {
  data: unknown[] | null;
  error: { code?: string } | null;
};

function projectCustomer(
  value: unknown,
  includeAdministrativeFields: boolean,
  includeDeletionState = false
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
    !("payterm" in value) ||
    (typeof value.payterm !== "string" && value.payterm !== null)
  ) {
    return null;
  }

  const customer: CustomerListRow = {
    customer_id: value.custno,
    customer_name: value.custname ?? "",
    customer_address: value.address,
    terms: value.payterm,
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
  if (includeDeletionState) {
    if (!("is_deleted" in value) || typeof value.is_deleted !== "boolean") {
      return null;
    }
    customer.is_deleted = value.is_deleted;
  }

  return customer;
}

type CustomerMutationInput = {
  customer_id: string;
  customer_name: string;
  customer_address: string;
  terms: string;
};

type CustomerFieldErrors = Partial<Record<keyof CustomerMutationInput, string>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function characterLength(value: string) {
  return Array.from(value).length;
}

function parseCustomerMutation(
  value: unknown,
  maxCustomerNumberLength: number
): { input: CustomerMutationInput; fieldErrors: CustomerFieldErrors } | {
  input: null;
  fieldErrors: CustomerFieldErrors;
} {
  const fieldErrors: CustomerFieldErrors = {};
  const allowedFields = new Set([
    "customer_id",
    "customer_name",
    "customer_address",
    "terms",
  ]);

  if (!isRecord(value) || Object.keys(value).some((field) => !allowedFields.has(field))) {
    return { input: null, fieldErrors };
  }
  const body = value;

  const customerId =
    typeof body.customer_id === "string" ? body.customer_id.trim() : "";
  if (!customerId) {
    fieldErrors.customer_id = "Customer number is required.";
  } else if (
    characterLength(customerId) > maxCustomerNumberLength ||
    customerId.includes("\u0000")
  ) {
    fieldErrors.customer_id = `Customer number must be ${maxCustomerNumberLength} characters or fewer.`;
  }

  function requiredText(
    field: "customer_name" | "customer_address",
    label: string,
    maxLength: number,
  ): string {
    const raw = body[field];
    if (typeof raw !== "string") {
      fieldErrors[field] = `${label} is required.`;
      return "";
    }

    const text = raw.trim();
    if (!text) {
      fieldErrors[field] = `${label} is required.`;
      return "";
    }
    if (text.includes("\u0000")) {
      fieldErrors[field] = `${label} contains an invalid character.`;
      return "";
    }
    if (characterLength(text) > maxLength) {
      fieldErrors[field] = `${label} must be ${maxLength} characters or fewer.`;
      return "";
    }
    return text;
  }

  const customerName = requiredText(
    "customer_name",
    "Customer name",
    MAX_CUSTOMER_NAME_LENGTH
  );
  const customerAddress = requiredText(
    "customer_address",
    "Customer address",
    MAX_CUSTOMER_ADDRESS_LENGTH
  );
  const rawTerms = body.terms;
  let terms = "";
  if (typeof rawTerms !== "string" || !rawTerms.trim()) {
    fieldErrors.terms = "Payment terms are required.";
  } else if (!PAYMENT_TERMS.includes(rawTerms.trim())) {
    fieldErrors.terms = "Enter one of the allowed payment terms.";
  } else {
    terms = rawTerms.trim();
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { input: null, fieldErrors };
  }

  return {
    input: {
      customer_id: customerId,
      customer_name: customerName,
      customer_address: customerAddress,
      terms,
    },
    fieldErrors,
  };
}

function customerMutationAuthorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireRight>>,
    { status: "ok" }
  >
) {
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
          ? "Sign in to change customers."
          : status === 403
            ? "You do not have permission to change customers."
            : "Customer access is temporarily unavailable.",
    },
    { status }
  );
}

async function readMutationBody(request: Request) {
  try {
    return { body: await request.json(), error: null };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return { body: null, error: "Submit valid customer data." };
    }
    throw error;
  }
}

function projectMutationResult(
  value: unknown,
  role: "User" | "Admin" | "Superadmin"
) {
  const customer = projectCustomer(
    value,
    role === "Admin" || role === "Superadmin"
  );

  return customer;
}

function databaseMutationError(
  operation: "create" | "edit",
  code: string | undefined
) {
  if (code === "23505") {
    return NextResponse.json(
      { error: "A customer with this number already exists.", fieldErrors: {
        customer_id: "This customer number is already in use.",
      } },
      { status: 409 }
    );
  }
  if (code === "23514") {
    return NextResponse.json(
      { error: "Check the customer fields and try again." },
      { status: 400 }
    );
  }
  if (code === "22001") {
    return NextResponse.json(
      { error: "One or more customer fields exceed the allowed length." },
      { status: 400 }
    );
  }

  console.error(`Customer ${operation} query failed:`, {
    code: code ?? "unknown",
  });
  return NextResponse.json(
    { error: `Unable to ${operation === "create" ? "add" : "save"} this customer. Please try again.` },
    { status: 503 }
  );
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

  const deletionFilter = (params.get("deletion") ?? "active").toLowerCase();
  const statusFilter = (
    params.get("status") ?? (deletionFilter === "inactive" ? "all" : "active")
  ).toLowerCase();

  if (!["active", "inactive", "all"].includes(statusFilter)) {
    return NextResponse.json(
      { error: "Select a valid customer status filter." },
      { status: 400 }
    );
  }

  if (!["active", "inactive", "all"].includes(deletionFilter)) {
    return NextResponse.json(
      { error: "Select a valid customer deletion filter." },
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

  if (
    !canViewAdministrativeFields &&
    (statusFilter !== "active" || deletionFilter !== "active")
  ) {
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
    ? "custno,custname,address,payterm,status,stamp,is_deleted"
    : "custno,custname,address,payterm";

  async function customerQuery(
    searchColumn?: "custno" | "custname" | "address" | "payterm"
  ): Promise<CustomerQueryResult> {
    let query = admin
      .from("customer")
      .select(columns);

    if (deletionFilter !== "all") {
      query = query.eq("is_deleted", deletionFilter === "inactive");
    }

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
        customerQuery("payterm"),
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
        canViewAdministrativeFields,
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

export async function POST(request: Request) {
  const authorization = await requireRight("CUSTOMER", "ADD");
  if (authorization.status !== "ok") {
    return customerMutationAuthorizationError(authorization);
  }

  const parsedBody = await readMutationBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 });
  }

  const parsed = parseCustomerMutation(
    parsedBody.body,
    MAX_NEW_CUSTOMER_NUMBER_LENGTH
  );
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the highlighted customer fields.",
        ...(Object.keys(parsed.fieldErrors).length > 0
          ? { fieldErrors: parsed.fieldErrors }
          : {}),
      },
      { status: 400 }
    );
  }

  const { admin, role, authUserId } = authorization;
  let existing;
  try {
    existing = await admin
      .from("customer")
      .select("custno")
      .eq("custno", parsed.input.customer_id)
      .maybeSingle();
  } catch {
    console.error("Customer duplicate check failed.");
    return NextResponse.json(
      { error: "Unable to verify the customer number. Please try again." },
      { status: 503 }
    );
  }

  if (existing.error) {
    console.error("Customer duplicate check failed:", {
      code: existing.error.code ?? "unknown",
    });
    return NextResponse.json(
      { error: "Unable to verify the customer number. Please try again." },
      { status: 503 }
    );
  }
  if (existing.data) {
    return NextResponse.json(
      {
        error: "A customer with this number already exists.",
        fieldErrors: {
          customer_id: "This customer number is already in use.",
        },
      },
      { status: 409 }
    );
  }

  let result;
  try {
    result = await admin.rpc("manage_customer", {
      p_action: "ADD",
      p_custno: parsed.input.customer_id,
      p_custname: parsed.input.customer_name,
      p_address: parsed.input.customer_address,
      p_payterm: parsed.input.terms,
      p_actor_auth_user_id: authUserId,
    });
  } catch {
    console.error("Customer create query failed.");
    return NextResponse.json(
      { error: "Unable to add this customer. Please try again." },
      { status: 503 }
    );
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to change customers." },
        { status: 403 }
      );
    }
    return databaseMutationError("create", result.error.code);
  }
  const customer = projectMutationResult(result.data, role);
  if (!customer) {
    console.error("Customer create query returned an invalid row.");
    return NextResponse.json(
      { error: "Unable to add this customer. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ customer }, { status: 201 });
}

export async function PUT(request: Request) {
  const authorization = await requireRight("CUSTOMER", "EDIT");
  if (authorization.status !== "ok") {
    return customerMutationAuthorizationError(authorization);
  }

  const parsedBody = await readMutationBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 });
  }

  const parsed = parseCustomerMutation(
    parsedBody.body,
    MAX_CUSTOMER_NUMBER_LENGTH
  );
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the highlighted customer fields.",
        ...(Object.keys(parsed.fieldErrors).length > 0
          ? { fieldErrors: parsed.fieldErrors }
          : {}),
      },
      { status: 400 }
    );
  }

  const { admin, role, authUserId } = authorization;
  let result;
  try {
    result = await admin.rpc("manage_customer", {
      p_action: "EDIT",
      p_custno: parsed.input.customer_id,
      p_custname: parsed.input.customer_name,
      p_address: parsed.input.customer_address,
      p_payterm: parsed.input.terms,
      p_actor_auth_user_id: authUserId,
    });
  } catch {
    console.error("Customer edit query failed.");
    return NextResponse.json(
      { error: "Unable to save this customer. Please try again." },
      { status: 503 }
    );
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to change customers." },
        { status: 403 }
      );
    }
    return databaseMutationError("edit", result.error.code);
  }
  if (!result.data) {
    return NextResponse.json(
      { error: "This active customer could not be found. Refresh the list and try again." },
      { status: 404 }
    );
  }

  const customer = projectMutationResult(result.data, role);
  if (!customer) {
    console.error("Customer edit query returned an invalid row.");
    return NextResponse.json(
      { error: "Unable to save this customer. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ customer });
}
