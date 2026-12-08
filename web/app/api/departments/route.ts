import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

const MAX_SEARCH_LENGTH = 100;
const MAX_DEPARTMENT_CODE_LENGTH = 3;
const MAX_DEPARTMENT_NAME_LENGTH = 20;

type DepartmentRow = {
  department_code: string;
  department_name: string;
  is_deleted?: boolean;
  stamp?: string;
};
type DepartmentQueryResult = {
  data: unknown[] | null;
  error: { code?: string } | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function characterLength(value: string) {
  return Array.from(value).length;
}

function escapeLikePattern(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

function projectDepartment(
  value: unknown,
  includeAdministrativeFields: boolean
): DepartmentRow | null {
  if (
    !isRecord(value) ||
    typeof value.deptcode !== "string" ||
    (typeof value.deptname !== "string" && value.deptname !== null)
  ) {
    return null;
  }

  const department: DepartmentRow = {
    department_code: value.deptcode,
    department_name: value.deptname ?? "",
  };
  if (!includeAdministrativeFields) return department;

  if (
    typeof value.is_deleted !== "boolean" ||
    (typeof value.stamp !== "string" && value.stamp !== null)
  ) {
    return null;
  }

  department.is_deleted = value.is_deleted;
  department.stamp = value.stamp ?? "";
  return department;
}

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireRight>>,
    { status: "ok" }
  >,
  operation: "view" | "change" = "change"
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
          ? operation === "view"
            ? "Sign in to view departments."
            : "Sign in to change departments."
          : status === 403
            ? operation === "view"
              ? "You do not have access to department records."
              : "You do not have permission to change departments."
            : "Department access is temporarily unavailable.",
    },
    { status }
  );
}

function mutationDatabaseError(
  action: "ADD" | "EDIT" | "DELETE" | "RESTORE",
  error: unknown
) {
  const code =
    typeof error === "object" && error !== null && "code" in error &&
    typeof error.code === "string"
      ? error.code
      : "unknown";
  const message =
    typeof error === "object" && error !== null && "message" in error &&
    typeof error.message === "string"
      ? error.message
      : "";

  if (action === "ADD" && code === "23505") {
    return NextResponse.json(
      { error: "A department with this code already exists." },
      { status: 409 }
    );
  }

  if (
    action === "DELETE" &&
    code === "P0001" &&
    /^Cannot delete department row: \d+ active related record\(s\) still exist\.$/.test(
      message
    )
  ) {
    return NextResponse.json(
      { error: "This department has active Job History records and cannot be deactivated." },
      { status: 409 }
    );
  }

  if (code === "42501") {
    return NextResponse.json(
      { error: "You are not authorized to perform this department action." },
      { status: 403 }
    );
  }

  console.error(`Department ${action.toLowerCase()} query failed:`, { code });
  return NextResponse.json(
    { error: "Unable to save this department. Please try again or contact support." },
    { status: 503 }
  );
}

async function performDepartmentAction(
  authorization: Extract<
    Awaited<ReturnType<typeof requireRight>>,
    { status: "ok" }
  >,
  action: "ADD" | "EDIT" | "DELETE" | "RESTORE",
  departmentCode: string,
  departmentName: string | null
) {
  if (!authorization.authUserId) {
    return NextResponse.json(
      { error: "Unable to verify the acting account." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_department", {
      p_action: action,
      p_deptcode: departmentCode,
      p_deptname: departmentName,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return mutationDatabaseError(action, error);
  }

  if (result.error) return mutationDatabaseError(action, result.error);
  if (result.data !== true) {
    return NextResponse.json(
      {
        error:
          action === "ADD"
            ? "Unable to add this department."
            : "Department not found or no longer available.",
      },
      { status: action === "ADD" ? 503 : 404 }
    );
  }

  return null;
}

export async function GET(request: Request) {
  const authorization = await requireRight("DEPARTMENT");
  if (authorization.status !== "ok") {
    return authorizationError(authorization, "view");
  }

  const params = new URL(request.url).searchParams;
  const deletionFilter = (params.get("deletion") ?? "active").toLowerCase();
  if (!["active", "inactive", "all"].includes(deletionFilter)) {
    return NextResponse.json(
      { error: "Select a valid department deletion filter." },
      { status: 400 }
    );
  }

  const canViewInactive =
    authorization.role === "Admin" || authorization.role === "Superadmin";
  if (!canViewInactive && deletionFilter !== "active") {
    return NextResponse.json(
      { error: "Only administrators can view inactive departments." },
      { status: 403 }
    );
  }

  const search = (params.get("search") ?? "").trim();
  if (
    search.length > MAX_SEARCH_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(search)
  ) {
    return NextResponse.json(
      { error: "Enter a valid department search." },
      { status: 400 }
    );
  }

  const columns = canViewInactive
    ? "deptcode,deptname,is_deleted,stamp"
    : "deptcode,deptname";
  const searchPattern = `%${escapeLikePattern(search)}%`;
  const admin = authorization.admin;

  async function departmentQuery(
    searchColumn?: "deptcode" | "deptname",
    applyDeletionFilter = true
  ): Promise<DepartmentQueryResult> {
    let query = admin.from("department").select(columns);
    if (applyDeletionFilter && deletionFilter !== "all") {
      query = query.eq("is_deleted", deletionFilter === "inactive");
    }
    if (search && searchColumn) {
      query = query.ilike(searchColumn, searchPattern);
    }
    return query.order("deptcode", { ascending: true });
  }

  let results: DepartmentQueryResult[];
  try {
    results = search
      ? await Promise.all([
          departmentQuery("deptcode"),
          departmentQuery("deptname"),
        ])
      : [await departmentQuery()];
  } catch (error) {
    console.error("Department list query failed:", {
      code:
        typeof error === "object" && error !== null && "code" in error &&
        typeof error.code === "string"
          ? error.code
          : "unknown",
    });
    return NextResponse.json(
      { error: "Unable to load departments. Please try again." },
      { status: 503 }
    );
  }

  const failedResult = results.find(
    (result) => result.error !== null || !Array.isArray(result.data)
  );
  if (failedResult) {
    console.error("Department list query failed:", {
      code: failedResult.error?.code ?? "invalid_result",
    });
    return NextResponse.json(
      { error: "Unable to load departments. Please try again." },
      { status: 503 }
    );
  }

  const departments = new Map<string, DepartmentRow>();
  for (const result of results) {
    for (const row of result.data ?? []) {
      const department = projectDepartment(row, canViewInactive);
      if (!department) {
        console.error("Department list query returned an invalid row.");
        return NextResponse.json(
          { error: "Unable to load departments. Please try again." },
          { status: 503 }
        );
      }
      departments.set(department.department_code, department);
    }
  }

  let counts: { active: number; inactive: number; all: number } | undefined;
  if (canViewInactive) {
    let countResults: DepartmentQueryResult[];
    try {
      countResults = search
        ? await Promise.all([
            departmentQuery("deptcode", false),
            departmentQuery("deptname", false),
          ])
        : [await departmentQuery(undefined, false)];
    } catch (error) {
      console.error("Department count query failed:", {
        code:
          typeof error === "object" && error !== null && "code" in error &&
          typeof error.code === "string"
            ? error.code
            : "unknown",
      });
      return NextResponse.json(
        { error: "Unable to load departments. Please try again." },
        { status: 503 }
      );
    }

    const countFailedResult = countResults.find(
      (result) => result.error !== null || !Array.isArray(result.data)
    );
    if (countFailedResult) {
      console.error("Department count query failed:", {
        code: countFailedResult.error?.code ?? "invalid_result",
      });
      return NextResponse.json(
        { error: "Unable to load departments. Please try again." },
        { status: 503 }
      );
    }

    const countedDepartments = new Map<string, unknown>();
    for (const result of countResults) {
      for (const row of result.data ?? []) {
        if (isRecord(row) && typeof row.deptcode === "string") {
          countedDepartments.set(row.deptcode, row);
        }
      }
    }
    const inactive = [...countedDepartments.values()].filter((row) =>
      isRecord(row) && row.is_deleted === true
    ).length;
    const all = countedDepartments.size;
    counts = { active: all - inactive, inactive, all };
  }

  return NextResponse.json(
    {
      departments: [...departments.values()].sort((left, right) =>
        left.department_code.localeCompare(right.department_code)
      ),
      ...(counts ? { counts } : {}),
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const authorization = await requireRight("DEPARTMENT", "ADD_DEPARTMENT");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Submit a valid department." },
      { status: 400 }
    );
  }

  if (
    !isRecord(body) ||
    Object.keys(body).length !== 2 ||
    Object.keys(body).some((key) =>
      key !== "department_code" && key !== "department_name"
    )
  ) {
    return NextResponse.json(
      { error: "Submit a valid department." },
      { status: 400 }
    );
  }

  const departmentCode =
    typeof body.department_code === "string" ? body.department_code.trim() : "";
  const departmentName =
    typeof body.department_name === "string" ? body.department_name.trim() : "";
  if (
    !departmentCode ||
    characterLength(departmentCode) > MAX_DEPARTMENT_CODE_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(departmentCode) ||
    !departmentName ||
    characterLength(departmentName) > MAX_DEPARTMENT_NAME_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(departmentName)
  ) {
    return NextResponse.json(
      { error: "Correct the department code and name." },
      { status: 400 }
    );
  }

  const failure = await performDepartmentAction(
    authorization,
    "ADD",
    departmentCode,
    departmentName
  );
  if (failure) return failure;

  return NextResponse.json(
    { department_code: departmentCode },
    { status: 201 }
  );
}

export async function PUT(request: Request) {
  const authorization = await requireRight("DEPARTMENT", "EDIT_DEPARTMENT");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Submit a valid department update." },
      { status: 400 }
    );
  }

  if (
    !isRecord(body) ||
    Object.keys(body).length !== 2 ||
    Object.keys(body).some((key) =>
      key !== "department_code" && key !== "department_name"
    )
  ) {
    return NextResponse.json(
      { error: "Submit a valid department update." },
      { status: 400 }
    );
  }

  const departmentCode =
    typeof body.department_code === "string" ? body.department_code.trim() : "";
  const departmentName =
    typeof body.department_name === "string" ? body.department_name.trim() : "";
  if (
    !departmentCode ||
    characterLength(departmentCode) > MAX_DEPARTMENT_CODE_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(departmentCode) ||
    !departmentName ||
    characterLength(departmentName) > MAX_DEPARTMENT_NAME_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(departmentName)
  ) {
    return NextResponse.json(
      { error: "Correct the department code and name." },
      { status: 400 }
    );
  }

  const failure = await performDepartmentAction(
    authorization,
    "EDIT",
    departmentCode,
    departmentName
  );
  if (failure) return failure;

  return NextResponse.json({ department_code: departmentCode });
}
