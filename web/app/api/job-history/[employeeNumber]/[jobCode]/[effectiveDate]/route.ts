import { NextResponse } from "next/server";
import { requireJobHistoryRight } from "@/lib/require-right";
import {
  isJobHistoryDate,
  normalizeJobHistoryCode,
  parseJobHistorySalary,
  isRecord,
} from "@/lib/job-history-validation";

type JobHistoryRouteContext = {
  params: Promise<{
    employeeNumber: string;
    jobCode: string;
    effectiveDate: string;
  }>;
};

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireJobHistoryRight>>,
    { status: "ok" }
  >,
  operation: "change" | "restore" = "change"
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
          ? "Sign in to change Job History."
          : status === 403
            ? operation === "restore"
              ? "Only administrators can restore Job History."
              : "You do not have permission to change Job History."
            : "Job History access is temporarily unavailable.",
    },
    { status }
  );
}

function mutationDatabaseError(error: unknown) {
  const code =
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
      ? error.code
      : "unknown";
  if (code === "23505") {
    return NextResponse.json(
      { error: "An active Job History record already exists for this Employee and Effective Date." },
      { status: 409 }
    );
  }
  if (code === "23503") {
    return NextResponse.json(
      { error: "Select an active Employee, Job, and Department." },
      { status: 409 }
    );
  }
  if (code === "22023" || code === "22001" || code === "23514" || code === "23502") {
    return NextResponse.json(
      { error: "Check the Job History fields and try again." },
      { status: 400 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "You are not authorized to perform this Job History action." },
      { status: 403 }
    );
  }
  console.error("Job History transition failed:", { code });
  return NextResponse.json(
    { error: "Unable to update Job History. Please try again or contact support." },
    { status: 503 }
  );
}

async function getRecordKey(context: JobHistoryRouteContext) {
  const params = await context.params;
  const employeeNumber = normalizeJobHistoryCode(params.employeeNumber);
  const jobCode = normalizeJobHistoryCode(params.jobCode);
  if (!employeeNumber || !jobCode || !isJobHistoryDate(params.effectiveDate)) {
    return null;
  }
  return {
    employeeNumber,
    jobCode,
    effectiveDate: params.effectiveDate,
  };
}

async function readJson(request: Request) {
  try {
    return { body: await request.json(), valid: true as const };
  } catch {
    return { body: null, valid: false as const };
  }
}

function validBody(
  value: unknown,
  expectedKeys: string[]
): value is Record<string, unknown> {
  return isRecord(value) &&
    Object.keys(value).length === expectedKeys.length &&
    Object.keys(value).every((key) => expectedKeys.includes(key));
}

async function performTransition(
  authorization: Extract<
    Awaited<ReturnType<typeof requireJobHistoryRight>>,
    { status: "ok" }
  >,
  action: "EDIT" | "DELETE" | "RESTORE",
  key: NonNullable<Awaited<ReturnType<typeof getRecordKey>>>,
  fields?: {
    jobCode: string;
    departmentCode: string;
    effectiveDate: string;
    salary: string;
  }
) {
  if (!authorization.authUserId) {
    return NextResponse.json(
      { error: "Unable to verify the acting account." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_jobhistory", {
      p_action: action,
      p_empno: key.employeeNumber,
      p_original_jobcode: key.jobCode,
      p_original_effdate: key.effectiveDate,
      p_jobcode: fields?.jobCode ?? null,
      p_deptcode: fields?.departmentCode ?? null,
      p_effdate: fields?.effectiveDate ?? null,
      p_salary: fields?.salary ?? null,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return mutationDatabaseError(error);
  }
  if (result.error) return mutationDatabaseError(result.error);
  if (result.data !== true) {
    return NextResponse.json(
      { error: "Job History record not found or no longer available." },
      { status: 404 }
    );
  }
  return null;
}

export async function PUT(
  request: Request,
  context: JobHistoryRouteContext
) {
  const authorization = await requireJobHistoryRight("EDIT_JOB_HISTORY");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  const key = await getRecordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Job History record key." },
      { status: 400 }
    );
  }

  const parsed = await readJson(request);
  if (
    !parsed.valid ||
    !validBody(parsed.body, [
      "job_code",
      "department_code",
      "effective_date",
      "salary",
    ])
  ) {
    return NextResponse.json(
      { error: "Submit valid Job History fields." },
      { status: 400 }
    );
  }

  const jobCode = normalizeJobHistoryCode(parsed.body.job_code);
  const departmentCode = normalizeJobHistoryCode(parsed.body.department_code);
  const effectiveDate = parsed.body.effective_date;
  const salary = parseJobHistorySalary(parsed.body.salary);
  if (
    !jobCode ||
    !departmentCode ||
    !isJobHistoryDate(effectiveDate) ||
    salary === null
  ) {
    return NextResponse.json(
      { error: "Job, Department, Effective Date, and valid Salary are required." },
      { status: 400 }
    );
  }

  const failure = await performTransition(authorization, "EDIT", key, {
    jobCode,
    departmentCode,
    effectiveDate,
    salary,
  });
  if (failure) return failure;
  return NextResponse.json({
    employee_number: key.employeeNumber,
    job_code: jobCode,
    effective_date: effectiveDate,
  });
}

export async function DELETE(
  _request: Request,
  context: JobHistoryRouteContext
) {
  const authorization = await requireJobHistoryRight("DELETE_JOB_HISTORY");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  const key = await getRecordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Job History record key." },
      { status: 400 }
    );
  }
  const failure = await performTransition(authorization, "DELETE", key);
  if (failure) return failure;
  return NextResponse.json({
    employee_number: key.employeeNumber,
    job_code: key.jobCode,
    effective_date: key.effectiveDate,
  });
}

export async function PATCH(
  request: Request,
  context: JobHistoryRouteContext
) {
  const authorization = await requireJobHistoryRight("DELETE_JOB_HISTORY");
  if (authorization.status !== "ok") {
    return authorizationError(authorization, "restore");
  }
  if (
    authorization.role !== "Admin" &&
    authorization.role !== "Superadmin"
  ) {
    return authorizationError(
      { status: "forbidden" },
      "restore"
    );
  }

  const parsed = await readJson(request);
  if (
    !parsed.valid ||
    !validBody(parsed.body, ["is_deleted"]) ||
    parsed.body.is_deleted !== false
  ) {
    return NextResponse.json(
      { error: "Submit a valid restore request." },
      { status: 400 }
    );
  }

  const key = await getRecordKey(context);
  if (!key) {
    return NextResponse.json(
      { error: "Enter a valid Job History record key." },
      { status: 400 }
    );
  }
  const failure = await performTransition(authorization, "RESTORE", key);
  if (failure) return failure;
  return NextResponse.json({
    employee_number: key.employeeNumber,
    job_code: key.jobCode,
    effective_date: key.effectiveDate,
  });
}
