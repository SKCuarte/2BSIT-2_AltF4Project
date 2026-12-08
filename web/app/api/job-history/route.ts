import { NextResponse } from "next/server";
import { findCurrentJobHistory } from "@/lib/job-history.mjs";
import { requireJobHistoryRight } from "@/lib/require-right";
import {
  isJobHistoryDate,
  normalizeJobHistoryCode,
  parseJobHistorySalary,
  isRecord,
} from "@/lib/job-history-validation";

type RawHistory = {
  empno: string;
  jobcode: string;
  effdate: string;
  salary: string | number | null;
  deptcode: string | null;
  is_deleted: boolean;
  stamp: string | null;
};

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireJobHistoryRight>>,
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
          ? "Sign in to view Job History."
          : status === 403
            ? "You do not have access to Job History."
            : "Job History access is temporarily unavailable.",
    },
    { status }
  );
}

function databaseErrorCode(error: unknown) {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : "unknown";
}

function mutationDatabaseError(error: unknown) {
  const code = databaseErrorCode(error);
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
  console.error("Job History mutation failed:", { code });
  return NextResponse.json(
    { error: "Unable to save Job History. Please try again or contact support." },
    { status: 503 }
  );
}

function validHistoryRow(value: unknown): value is RawHistory {
  return isRecord(value) &&
    typeof value.empno === "string" &&
    typeof value.jobcode === "string" &&
    typeof value.effdate === "string" &&
    (typeof value.salary === "string" ||
      typeof value.salary === "number" ||
      value.salary === null) &&
    (typeof value.deptcode === "string" || value.deptcode === null) &&
    typeof value.is_deleted === "boolean" &&
    (typeof value.stamp === "string" || value.stamp === null);
}

function validMutationBody(
  value: unknown,
  expectedKeys: string[]
): value is Record<string, unknown> {
  return isRecord(value) &&
    Object.keys(value).length === expectedKeys.length &&
    Object.keys(value).every((key) => expectedKeys.includes(key));
}

function parseHistoryFields(body: Record<string, unknown>) {
  const jobCode = normalizeJobHistoryCode(body.job_code);
  const departmentCode = normalizeJobHistoryCode(body.department_code);
  const effectiveDate = body.effective_date;
  const salary = parseJobHistorySalary(body.salary);
  if (
    !jobCode ||
    !departmentCode ||
    !isJobHistoryDate(effectiveDate) ||
    salary === null
  ) {
    return null;
  }
  return {
    jobCode,
    departmentCode,
    effectiveDate,
    salary,
  };
}

export async function GET(request: Request) {
  const authorization = await requireJobHistoryRight("VIEW_JOB_HISTORY");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const params = new URL(request.url).searchParams;
  const employeeNumber = normalizeJobHistoryCode(
    params.get("employee_number")
  );
  if (!employeeNumber) {
    return NextResponse.json(
      { error: "Select a valid Employee before viewing Job History." },
      { status: 400 }
    );
  }

  const canViewInactive =
    authorization.role === "Admin" || authorization.role === "Superadmin";
  const deletionFilter = (params.get("deletion") ?? "active").toLowerCase();
  if (!["active", "inactive", "all"].includes(deletionFilter)) {
    return NextResponse.json(
      { error: "Select a valid Job History filter." },
      { status: 400 }
    );
  }
  if (!canViewInactive && deletionFilter !== "active") {
    return NextResponse.json(
      { error: "Only administrators can view inactive Job History." },
      { status: 403 }
    );
  }

  let historyResult;
  try {
    historyResult = await authorization.admin
      .from("jobhistory")
      .select("empno,jobcode,effdate,salary,deptcode,is_deleted,stamp")
      .eq("empno", employeeNumber)
      .order("effdate", { ascending: false })
      .order("jobcode", { ascending: true });
  } catch (error) {
    console.error("Job History query failed:", {
      code: databaseErrorCode(error),
    });
    return NextResponse.json(
      { error: "Unable to load Job History. Please try again." },
      { status: 503 }
    );
  }

  if (historyResult.error || !Array.isArray(historyResult.data)) {
    console.error("Job History query failed:", {
      code: historyResult.error?.code ?? "invalid_result",
    });
    return NextResponse.json(
      { error: "Unable to load Job History. Please try again." },
      { status: 503 }
    );
  }
  if (!historyResult.data.every(validHistoryRow)) {
    console.error("Job History query returned an invalid row.");
    return NextResponse.json(
      { error: "Unable to load Job History. Please try again." },
      { status: 503 }
    );
  }

  const allRows = historyResult.data;
  const rows = canViewInactive
    ? allRows.filter((row) =>
        deletionFilter === "all" ||
        row.is_deleted === (deletionFilter === "inactive")
      )
    : allRows.filter((row) => !row.is_deleted);
  const currentRow = findCurrentJobHistory(
    allRows,
    new Date().toISOString().slice(0, 10)
  );

  const jobCodes = [...new Set(allRows.map((row) => row.jobcode))];
  const departmentCodes = [
    ...new Set(
      allRows.flatMap((row) => row.deptcode === null ? [] : [row.deptcode])
    ),
  ];

  let jobResult = { data: [] as unknown[] | null, error: null as { code?: string } | null };
  let departmentResult = {
    data: [] as unknown[] | null,
    error: null as { code?: string } | null,
  };
  try {
    [jobResult, departmentResult] = await Promise.all([
      jobCodes.length
        ? authorization.admin
            .from("job")
            .select("jobcode,jobdesc")
            .in("jobcode", jobCodes)
        : Promise.resolve({ data: [], error: null }),
      departmentCodes.length
        ? authorization.admin
            .from("department")
            .select("deptcode,deptname")
            .in("deptcode", departmentCodes)
        : Promise.resolve({ data: [], error: null }),
    ]);
  } catch (error) {
    console.error("Job History label query failed:", {
      code: databaseErrorCode(error),
    });
    return NextResponse.json(
      { error: "Unable to load Job History. Please try again." },
      { status: 503 }
    );
  }

  if (jobResult.error || departmentResult.error ||
      !Array.isArray(jobResult.data) || !Array.isArray(departmentResult.data)) {
    console.error("Job History label query failed:", {
      code:
        jobResult.error?.code ??
        departmentResult.error?.code ??
        "invalid_result",
    });
    return NextResponse.json(
      { error: "Unable to load Job History. Please try again." },
      { status: 503 }
    );
  }

  const jobLabels = new Map<string, string>();
  for (const job of jobResult.data) {
    if (
      isRecord(job) &&
      typeof job.jobcode === "string" &&
      (typeof job.jobdesc === "string" || job.jobdesc === null)
    ) {
      jobLabels.set(job.jobcode, job.jobdesc ?? "");
    }
  }
  const departmentLabels = new Map<string, string>();
  for (const department of departmentResult.data) {
    if (
      isRecord(department) &&
      typeof department.deptcode === "string" &&
      (typeof department.deptname === "string" || department.deptname === null)
    ) {
      departmentLabels.set(department.deptcode, department.deptname ?? "");
    }
  }
  if (
    jobLabels.size !== jobResult.data.length ||
    departmentLabels.size !== departmentResult.data.length
  ) {
    console.error("Job History label query returned invalid rows.");
    return NextResponse.json(
      { error: "Unable to load Job History. Please try again." },
      { status: 503 }
    );
  }

  function projectHistory(row: RawHistory) {
    return {
      employee_number: row.empno,
      job_code: row.jobcode,
      job: jobLabels.get(row.jobcode) || row.jobcode,
      department_code: row.deptcode,
      department: row.deptcode
        ? departmentLabels.get(row.deptcode) || row.deptcode
        : "",
      effective_date: row.effdate,
      salary: row.salary === null ? null : String(row.salary),
      status: row.is_deleted ? "Inactive" as const : "Active" as const,
      stamp: row.stamp ?? "",
      ...(canViewInactive ? { is_deleted: row.is_deleted } : {}),
    };
  }

  const activeCount = allRows.filter((row) => !row.is_deleted).length;
  const inactiveCount = allRows.length - activeCount;
  return NextResponse.json(
    {
      records: rows.map(projectHistory),
      current_assignment: currentRow ? projectHistory(currentRow) : null,
      counts: canViewInactive
        ? {
            active: activeCount,
            inactive: inactiveCount,
            all: allRows.length,
          }
        : { active: activeCount },
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const authorization = await requireJobHistoryRight("ADD_JOB_HISTORY");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Submit valid Job History fields." },
      { status: 400 }
    );
  }
  if (
    !validMutationBody(body, [
      "employee_number",
      "job_code",
      "department_code",
      "effective_date",
      "salary",
    ])
  ) {
    return NextResponse.json(
      { error: "Submit only supported Job History fields." },
      { status: 400 }
    );
  }

  const employeeNumber = normalizeJobHistoryCode(body.employee_number);
  const fields = parseHistoryFields(body);
  if (!employeeNumber || !fields) {
    return NextResponse.json(
      { error: "Employee, Job, Department, Effective Date, and valid Salary are required." },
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
    result = await authorization.admin.rpc("manage_jobhistory", {
      p_action: "ADD",
      p_empno: employeeNumber,
      p_original_jobcode: null,
      p_original_effdate: null,
      p_jobcode: fields.jobCode,
      p_deptcode: fields.departmentCode,
      p_effdate: fields.effectiveDate,
      p_salary: fields.salary,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return mutationDatabaseError(error);
  }
  if (result.error) return mutationDatabaseError(result.error);
  if (result.data !== true) {
    return NextResponse.json(
      { error: "Unable to add this Job History record." },
      { status: 503 }
    );
  }
  return NextResponse.json(
    {
      employee_number: employeeNumber,
      job_code: fields.jobCode,
      effective_date: fields.effectiveDate,
    },
    { status: 201 }
  );
}
