import { NextResponse } from "next/server";
import { requireHRModuleAccess } from "@/lib/require-right";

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

  employee.status = value.is_deleted ? "Inactive" : value.status;
  employee.stamp = value.stamp ?? "";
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
