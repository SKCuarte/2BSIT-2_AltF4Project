import { NextResponse } from "next/server";
import { parseEmployeeMutation } from "@/lib/employee-mutation";
import { requireEmployeeRight } from "@/lib/require-right";

type EmployeeRouteContext = {
  params: Promise<{ employeeNumber: string }>;
};

const EMPLOYEE_COLUMNS =
  "empno,firstname,lastname,gender,birthdate,hiredate,sepdate,status,is_deleted";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function databaseErrorCode(error: unknown) {
  return typeof error === "object" && error !== null &&
      "code" in error && typeof error.code === "string"
    ? error.code
    : "unknown";
}

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireEmployeeRight>>,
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
          ? "Sign in to edit employees."
          : status === 403
            ? "You do not have permission to edit employees."
            : "Employee access is temporarily unavailable.",
    },
    { status }
  );
}

function databaseMutationError(error: unknown) {
  const code = databaseErrorCode(error);
  if (code === "23505") {
    return NextResponse.json(
      {
        error: "An employee with this number already exists.",
        fieldErrors: {
          employee_number: "This Employee Number is already in use.",
        },
      },
      { status: 409 }
    );
  }
  if (code === "23514" || code === "22001" || code === "23502") {
    return NextResponse.json(
      { error: "Check the employee fields and try again." },
      { status: 400 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "You do not have permission to change employees." },
      { status: 403 }
    );
  }
  if (code === "23503") {
    return NextResponse.json(
      {
        error:
          "Employee Number cannot be changed while related records reference this employee.",
      },
      { status: 409 }
    );
  }

  console.error("Employee edit query failed:", { code });
  return NextResponse.json(
    { error: "Unable to save this employee. Please try again." },
    { status: 503 }
  );
}

async function getEmployeeNumber(context: EmployeeRouteContext) {
  const employeeNumber = (await context.params).employeeNumber.trim();
  if (
    !employeeNumber ||
    Array.from(employeeNumber).length > 5 ||
    /[\u0000-\u001f\u007f]/.test(employeeNumber)
  ) {
    return null;
  }
  return employeeNumber;
}

export async function PUT(
  request: Request,
  context: EmployeeRouteContext
) {
  const authorization = await requireEmployeeRight("EDIT_EMPLOYEE");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const employeeNumber = await getEmployeeNumber(context);
  if (!employeeNumber) {
    return NextResponse.json(
      { error: "Enter a valid Employee Number." },
      { status: 400 }
    );
  }

  let currentResult;
  try {
    currentResult = await authorization.admin
      .from("employee")
      .select(EMPLOYEE_COLUMNS)
      .eq("empno", employeeNumber)
      .maybeSingle();
  } catch (error) {
    return databaseMutationError(error);
  }
  if (currentResult.error) {
    return databaseMutationError(currentResult.error);
  }
  if (!isRecord(currentResult.data)) {
    return NextResponse.json(
      { error: "Employee not found." },
      { status: 404 }
    );
  }

  const current = currentResult.data;
  if (
    current.status !== "Active" ||
    current.is_deleted !== false ||
    typeof current.empno !== "string" ||
    (typeof current.firstname !== "string" && current.firstname !== null) ||
    (typeof current.lastname !== "string" && current.lastname !== null) ||
    (typeof current.gender !== "string" && current.gender !== null) ||
    (current.gender !== null &&
      current.gender !== "M" &&
      current.gender !== "F") ||
    (typeof current.birthdate !== "string" && current.birthdate !== null) ||
    (typeof current.hiredate !== "string" && current.hiredate !== null) ||
    (typeof current.sepdate !== "string" && current.sepdate !== null)
  ) {
    if (current.status === "Inactive" || current.is_deleted === true) {
      return NextResponse.json(
        { error: "Inactive employees cannot be edited." },
        { status: 409 }
      );
    }
    console.error("Employee edit query returned an invalid row.");
    return NextResponse.json(
      { error: "Unable to load this employee. Please try again." },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return NextResponse.json(
        { error: "Submit valid employee data." },
        { status: 400 }
      );
    }
    throw error;
  }

  const parsed = parseEmployeeMutation(body, {
    employee_number: current.empno,
    first_name: current.firstname,
    last_name: current.lastname,
    gender: current.gender,
    birthdate: current.birthdate,
    hire_date: current.hiredate ?? "",
    sep_date: current.sepdate,
  });
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: parsed.invalidRequest
          ? "Submit only supported employee fields."
          : "Check the employee fields and try again.",
        fieldErrors: parsed.fieldErrors,
      },
      { status: 400 }
    );
  }

  let duplicate;
  try {
    duplicate = await authorization.admin
      .from("employee")
      .select("empno")
      .eq("empno", parsed.input.employee_number)
      .neq("empno", employeeNumber)
      .maybeSingle();
  } catch (error) {
    return databaseMutationError(error);
  }
  if (duplicate.error) {
    return databaseMutationError(duplicate.error);
  }
  if (duplicate.data) {
    return NextResponse.json(
      {
        error: "An employee with this number already exists.",
        fieldErrors: {
          employee_number: "This Employee Number is already in use.",
        },
      },
      { status: 409 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_employee", {
      p_action: "EDIT",
      p_empno: employeeNumber,
      p_firstname: parsed.input.first_name,
      p_lastname: parsed.input.last_name,
      p_gender: parsed.input.gender,
      p_birthdate: parsed.input.birthdate,
      p_hiredate: parsed.input.hire_date,
      p_sepdate: parsed.input.sep_date,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return databaseMutationError(error);
  }
  if (result.error) {
    return databaseMutationError(result.error);
  }
  if (!isRecord(result.data) || result.data.empno !== parsed.input.employee_number) {
    return NextResponse.json(
      { error: "Employee not found or no longer active." },
      { status: 409 }
    );
  }

  return NextResponse.json({ employee_number: result.data.empno });
}
