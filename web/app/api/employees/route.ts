import { NextResponse } from "next/server";
import {
  requireEmployeeRight,
  requireHRModuleAccess,
} from "@/lib/require-right";
import { parseEmployeeMutation } from "@/lib/employee-mutation";

const MAX_SEARCH_LENGTH = 100;
const EMPLOYEE_COLUMNS =
  "empno,lastname,firstname,gender,birthdate,hiredate,sepdate";
const ADMIN_EMPLOYEE_COLUMNS = `${EMPLOYEE_COLUMNS},status,stamp,is_deleted`;

type EmployeeRow = {
  employee_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  birthdate: string;
  hire_date: string;
  sep_date: string;
  status?: "Active" | "Inactive";
  stamp?: string;
  is_deleted?: boolean;
};

type EmployeeQueryResult = {
  data: unknown[] | null;
  error: { code?: string } | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function projectEmployee(
  value: unknown,
  includeAdministrativeFields: boolean
): EmployeeRow | null {
  if (
    !isRecord(value) ||
    typeof value.empno !== "string" ||
    (typeof value.firstname !== "string" && value.firstname !== null) ||
    (typeof value.lastname !== "string" && value.lastname !== null) ||
    (typeof value.gender !== "string" && value.gender !== null) ||
    (typeof value.birthdate !== "string" && value.birthdate !== null) ||
    (typeof value.hiredate !== "string" && value.hiredate !== null) ||
    (typeof value.sepdate !== "string" && value.sepdate !== null)
  ) {
    return null;
  }

  const employee: EmployeeRow = {
    employee_number: value.empno,
    first_name: value.firstname ?? "",
    last_name: value.lastname ?? "",
    gender: value.gender ?? "",
    birthdate: value.birthdate ?? "",
    hire_date: value.hiredate ?? "",
    sep_date: value.sepdate ?? "",
  };
  if (!includeAdministrativeFields) return employee;
  if (
    (value.status !== "Active" && value.status !== "Inactive") ||
    (typeof value.stamp !== "string" && value.stamp !== null) ||
    typeof value.is_deleted !== "boolean"
  ) {
    return null;
  }

  employee.status = value.status;
  employee.stamp = value.stamp ?? "";
  employee.is_deleted = value.is_deleted;
  return employee;
}

function databaseErrorCode(error: unknown) {
  return typeof error === "object" && error !== null &&
      "code" in error && typeof error.code === "string"
    ? error.code
    : "unknown";
}

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireHRModuleAccess>>,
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
          ? "Sign in to view employees."
          : status === 403
            ? "You do not have access to employee records."
            : "Employee access is temporarily unavailable.",
    },
    { status }
  );
}

function mutationAuthorizationError(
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
          ? "Sign in to add employees."
          : status === 403
            ? "You do not have permission to add employees."
            : "Employee access is temporarily unavailable.",
    },
    { status }
  );
}

async function readEmployeeMutationBody(request: Request) {
  try {
    return { body: await request.json(), error: null };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return { body: null, error: "Submit valid employee data." };
    }
    throw error;
  }
}

function employeeMutationDatabaseError(
  operation: "add" | "edit",
  error: unknown
) {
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
  if (operation === "edit" && code === "23503") {
    return NextResponse.json(
      {
        error:
          "Employee Number cannot be changed while related records reference this employee.",
      },
      { status: 409 }
    );
  }

  console.error(`Employee ${operation} query failed:`, { code });
  return NextResponse.json(
    {
      error: `Unable to ${operation === "add" ? "add" : "save"} this employee. Please try again.`,
    },
    { status: 503 }
  );
}

export async function GET(request: Request) {
  const authorization = await requireHRModuleAccess();
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const employeeAdmin = authorization.admin;
  const canViewAdministrativeFields =
    authorization.role === "Admin" || authorization.role === "Superadmin";
  const params = new URL(request.url).searchParams;
  const deletionFilter = (params.get("deletion") ?? "active").toLowerCase();
  if (!["active", "inactive", "all"].includes(deletionFilter)) {
    return NextResponse.json(
      { error: "Select a valid employee status filter." },
      { status: 400 }
    );
  }
  if (!canViewAdministrativeFields && deletionFilter !== "active") {
    return NextResponse.json(
      { error: "Only administrators can view inactive employees." },
      { status: 403 }
    );
  }

  const search = (params.get("search") ?? "").trim();
  if (
    search.length > MAX_SEARCH_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(search)
  ) {
    return NextResponse.json(
      { error: "Enter a valid employee search." },
      { status: 400 }
    );
  }

  const columns = canViewAdministrativeFields
    ? ADMIN_EMPLOYEE_COLUMNS
    : EMPLOYEE_COLUMNS;
  const searchPattern = `%${escapeLikePattern(search)}%`;

  async function employeeQuery(
    searchColumn?: "empno" | "firstname" | "lastname"
  ): Promise<EmployeeQueryResult> {
    let query = employeeAdmin.from("employee").select(columns);
    if (!canViewAdministrativeFields || deletionFilter === "active") {
      query = query.eq("status", "Active").eq("is_deleted", false);
    } else if (deletionFilter === "inactive") {
      query = query.or("status.eq.Inactive,is_deleted.eq.true");
    }
    if (search && searchColumn) {
      query = query.ilike(searchColumn, searchPattern);
    }
    return query.order("empno", { ascending: true });
  }

  let results: EmployeeQueryResult[];
  try {
    results = search
      ? await Promise.all([
          employeeQuery("empno"),
          employeeQuery("firstname"),
          employeeQuery("lastname"),
        ])
      : [await employeeQuery()];
  } catch (error) {
    console.error("Employee list query failed:", {
      code: databaseErrorCode(error),
    });
    return NextResponse.json(
      { error: "Unable to load employees. Please try again." },
      { status: 503 }
    );
  }

  const failedResult = results.find(
    (result) => result.error !== null || !Array.isArray(result.data)
  );
  if (failedResult) {
    console.error("Employee list query failed:", {
      code: failedResult.error?.code ?? "invalid_result",
    });
    return NextResponse.json(
      { error: "Unable to load employees. Please try again." },
      { status: 503 }
    );
  }

  const employees = new Map<string, EmployeeRow>();
  for (const result of results) {
    for (const row of result.data ?? []) {
      const employee = projectEmployee(row, canViewAdministrativeFields);
      if (!employee) {
        console.error("Employee list query returned an invalid row.");
        return NextResponse.json(
          { error: "Unable to load employees. Please try again." },
          { status: 503 }
        );
      }
      employees.set(employee.employee_number, employee);
    }
  }

  const payload: {
    employees: EmployeeRow[];
    counts?: { active: number; inactive: number; all: number };
  } = {
    employees: [...employees.values()].sort((left, right) =>
      left.employee_number.localeCompare(right.employee_number)
    ),
  };

  if (canViewAdministrativeFields) {
    let countResult: EmployeeQueryResult;
    try {
      countResult = await employeeAdmin
        .from("employee")
        .select("empno,status,is_deleted");
    } catch (error) {
      console.error("Employee count query failed:", {
        code: databaseErrorCode(error),
      });
      return NextResponse.json(
        { error: "Unable to load employee counts. Please try again." },
        { status: 503 }
      );
    }
    if (countResult.error || !Array.isArray(countResult.data)) {
      console.error("Employee count query failed:", {
        code: countResult.error?.code ?? "invalid_result",
      });
      return NextResponse.json(
        { error: "Unable to load employee counts. Please try again." },
        { status: 503 }
      );
    }

    const countedEmployees = new Map<string, "Active" | "Inactive">();
    for (const row of countResult.data) {
      if (
        !isRecord(row) ||
        typeof row.empno !== "string" ||
        typeof row.is_deleted !== "boolean" ||
        (row.status !== "Active" && row.status !== "Inactive")
      ) {
        console.error("Employee count query returned an invalid row.");
        return NextResponse.json(
          { error: "Unable to load employee counts. Please try again." },
          { status: 503 }
        );
      }
      countedEmployees.set(
        row.empno,
        row.is_deleted || row.status === "Inactive" ? "Inactive" : "Active"
      );
    }
    const inactive = [...countedEmployees.values()].filter(
      (status) => status === "Inactive"
    ).length;
    const all = countedEmployees.size;
    payload.counts = { active: all - inactive, inactive, all };
  }

  return NextResponse.json(payload);
}

export async function POST(request: Request) {
  const authorization = await requireEmployeeRight("ADD_EMPLOYEE");
  if (authorization.status !== "ok") {
    return mutationAuthorizationError(authorization);
  }

  const parsedBody = await readEmployeeMutationBody(request);
  if (parsedBody.error) {
    return NextResponse.json({ error: parsedBody.error }, { status: 400 });
  }
  const parsed = parseEmployeeMutation(parsedBody.body);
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

  const { admin, authUserId } = authorization;
  let duplicate;
  try {
    duplicate = await admin
      .from("employee")
      .select("empno")
      .eq("empno", parsed.input.employee_number)
      .maybeSingle();
  } catch (error) {
    return employeeMutationDatabaseError("add", error);
  }
  if (duplicate.error) {
    return employeeMutationDatabaseError("add", duplicate.error);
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
    result = await admin.rpc("manage_employee", {
      p_action: "ADD",
      p_empno: parsed.input.employee_number,
      p_firstname: parsed.input.first_name,
      p_lastname: parsed.input.last_name,
      p_gender: parsed.input.gender,
      p_birthdate: parsed.input.birthdate,
      p_hiredate: parsed.input.hire_date,
      p_sepdate: parsed.input.sep_date,
      p_actor_auth_user_id: authUserId,
    });
  } catch (error) {
    return employeeMutationDatabaseError("add", error);
  }
  if (result.error) {
    return employeeMutationDatabaseError("add", result.error);
  }
  if (
    !isRecord(result.data) ||
    result.data.empno !== parsed.input.employee_number
  ) {
    console.error("Employee add query returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to add this employee. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    { employee_number: result.data.empno },
    { status: 201 }
  );
}
