import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

type DepartmentRouteContext = {
  params: Promise<{ departmentCode: string }>;
};

const MAX_DEPARTMENT_CODE_LENGTH = 5;

function authorizationError(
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
          ? "Sign in to change departments."
          : status === 403
            ? "You do not have permission to change departments."
            : "Department access is temporarily unavailable.",
    },
    { status }
  );
}

async function getDepartmentCode(context: DepartmentRouteContext) {
  const code = (await context.params).departmentCode.trim();
  if (
    !code ||
    Array.from(code).length > MAX_DEPARTMENT_CODE_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(code)
  ) {
    return null;
  }
  return code;
}

function mutationDatabaseError(action: "DELETE" | "RESTORE", error: unknown) {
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
    { error: "Unable to update this department. Please try again or contact support." },
    { status: 503 }
  );
}

export async function DELETE(
  _request: Request,
  context: DepartmentRouteContext
) {
  const authorization = await requireRight("DEPARTMENT", "DELETE_DEPARTMENT");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const departmentCode = await getDepartmentCode(context);
  if (!departmentCode) {
    return NextResponse.json(
      { error: "Enter a valid department code." },
      { status: 400 }
    );
  }
  if (!authorization.authUserId) {
    return NextResponse.json(
      { error: "Unable to verify the acting account." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_department", {
      p_action: "DELETE",
      p_deptcode: departmentCode,
      p_deptname: null,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return mutationDatabaseError("DELETE", error);
  }
  if (result.error) {
    return mutationDatabaseError("DELETE", result.error);
  }
  if (result.data !== true) {
    return NextResponse.json(
      { error: "Department not found or is no longer active." },
      { status: 404 }
    );
  }

  return NextResponse.json({ department_code: departmentCode });
}

export async function PATCH(
  request: Request,
  context: DepartmentRouteContext
) {
  const authorization = await requireRight("DEPARTMENT", "DELETE_DEPARTMENT");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return NextResponse.json(
      { error: "Only administrators can restore departments." },
      { status: 403 }
    );
  }

  const contentType = request.headers.get("content-type");
  if (contentType?.includes("application/json")) {
    let body: unknown;
    try {
      body = await request.json();
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof TypeError) {
        return NextResponse.json(
          { error: "Submit a valid restore request." },
          { status: 400 }
        );
      }
      throw error;
    }
    if (
      typeof body !== "object" ||
      body === null ||
      Array.isArray(body) ||
      Object.keys(body).length !== 1 ||
      !("is_deleted" in body) ||
      body.is_deleted !== false
    ) {
      return NextResponse.json(
        { error: "Submit a valid restore request." },
        { status: 400 }
      );
    }
  }

  const departmentCode = await getDepartmentCode(context);
  if (!departmentCode) {
    return NextResponse.json(
      { error: "Enter a valid department code." },
      { status: 400 }
    );
  }
  if (!authorization.authUserId) {
    return NextResponse.json(
      { error: "Unable to verify the acting account." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_department", {
      p_action: "RESTORE",
      p_deptcode: departmentCode,
      p_deptname: null,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return mutationDatabaseError("RESTORE", error);
  }
  if (result.error) {
    return mutationDatabaseError("RESTORE", result.error);
  }
  if (result.data !== true) {
    return NextResponse.json(
      { error: "Department not found or is no longer inactive." },
      { status: 404 }
    );
  }

  return NextResponse.json({ department_code: departmentCode });
}
