export type SaleHeaderInput = {
  sales_date: string;
  customer_id: string;
  employee_id: string;
};

export type SaleHeaderFieldErrors = Partial<
  Record<keyof SaleHeaderInput, string>
>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseSaleHeaderInput(
  value: unknown
):
  | { input: SaleHeaderInput; fieldErrors: SaleHeaderFieldErrors }
  | { input: null; fieldErrors: SaleHeaderFieldErrors } {
  const fieldErrors: SaleHeaderFieldErrors = {};
  const allowedFields = new Set([
    "sales_date",
    "customer_id",
    "employee_id",
  ]);

  if (!isRecord(value)) {
    return { input: null, fieldErrors };
  }

  const body = value;
  if (Object.keys(body).some((field) => !allowedFields.has(field))) {
    return { input: null, fieldErrors };
  }

  let salesDate = "";
  if (
    typeof body.sales_date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(body.sales_date)
  ) {
    fieldErrors.sales_date = "Enter a valid sales date.";
  } else {
    const parsedDate = new Date(`${body.sales_date}T00:00:00.000Z`);
    if (
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== body.sales_date
    ) {
      fieldErrors.sales_date = "Enter a valid sales date.";
    } else {
      salesDate = body.sales_date;
    }
  }

  function requiredIdentifier(
    field: "customer_id" | "employee_id",
    label: string,
    maxLength: number
  ): string {
    const raw = body[field];
    if (typeof raw !== "string") {
      fieldErrors[field] = `Select a valid ${label}.`;
      return "";
    }

    const identifier = raw.trim();
    if (
      !identifier ||
      Array.from(identifier).length > maxLength ||
      identifier.includes("\u0000")
    ) {
      fieldErrors[field] =
        `${label} must be between 1 and ${maxLength} characters.`;
      return "";
    }
    return identifier;
  }

  const customerId = requiredIdentifier("customer_id", "customer number", 10);
  const employeeId = requiredIdentifier("employee_id", "employee number", 5);

  if (Object.keys(fieldErrors).length > 0) {
    return { input: null, fieldErrors };
  }

  return {
    input: {
      sales_date: salesDate,
      customer_id: customerId,
      employee_id: employeeId,
    },
    fieldErrors,
  };
}
