import { NextResponse } from "next/server";
import { requireJobRight } from "@/lib/require-right";

const MAX_SEARCH_LENGTH = 100;
const MAX_JOB_CODE_LENGTH = 5;
const MAX_JOB_DESCRIPTION_LENGTH = 20;

type JobRow = {
  job_code: string;
  description: string;
  status: "Active" | "Inactive";
  stamp: string;
  is_deleted?: boolean;
};

type JobQueryResult = {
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

function projectJob(
  value: unknown,
  includeAdministrativeFields: boolean
): JobRow | null {
  if (
    !isRecord(value) ||
    typeof value.jobcode !== "string" ||
    (typeof value.jobdesc !== "string" && value.jobdesc !== null)
  ) {
    return null;
  }

  const job: JobRow = {
    job_code: value.jobcode,
    description: value.jobdesc ?? "",
    status: value.status === "Inactive" ? "Inactive" : "Active",
    stamp:
      typeof value.stamp === "string"
        ? value.stamp
        : "",
  };
  if (includeAdministrativeFields && typeof value.is_deleted === "boolean") {
    job.is_deleted = value.is_deleted;
  }
  return job;
}

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireJobRight>>,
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
          ? "Sign in to view jobs."
          : status === 403
            ? "You do not have access to job records."
            : "Job access is temporarily unavailable.",
    },
    { status }
  );
}

function mutationDatabaseError(
  action: "ADD" | "EDIT",
  error: unknown
) {
  const code =
    typeof error === "object" && error !== null &&
    "code" in error && typeof error.code === "string"
      ? error.code
      : "unknown";

  if (action === "ADD" && code === "23505") {
    return NextResponse.json(
      { error: "A job with this code already exists." },
      { status: 409 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "You are not authorized to perform this job action." },
      { status: 403 }
    );
  }

  console.error(`Job ${action.toLowerCase()} query failed:`, { code });
  return NextResponse.json(
    { error: "Unable to save this job. Please try again or contact support." },
    { status: 503 }
  );
}

async function performJobAction(
  authorization: Extract<
    Awaited<ReturnType<typeof requireJobRight>>,
    { status: "ok" }
  >,
  action: "ADD" | "EDIT",
  jobCode: string,
  jobDescription: string | null
) {
  if (!authorization.authUserId) {
    return NextResponse.json(
      { error: "Unable to verify the acting account." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_job", {
      p_action: action,
      p_jobcode: jobCode,
      p_jobdesc: jobDescription,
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
            ? "Unable to add this job."
            : "Job not found or is no longer active.",
      },
      { status: action === "ADD" ? 503 : 404 }
    );
  }
  return null;
}

export async function GET(request: Request) {
  const authorization = await requireJobRight();
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  const authorized = authorization as Extract<
    Awaited<ReturnType<typeof requireJobRight>>,
    { status: "ok" }
  >;

  const canViewAdministrativeFields =
    authorized.role === "Admin" || authorized.role === "Superadmin";
  const params = new URL(request.url).searchParams;
  const deletionFilter = (params.get("deletion") ?? "active").toLowerCase();
  if (!["active", "inactive", "all"].includes(deletionFilter)) {
    return NextResponse.json(
      { error: "Select a valid job deletion filter." },
      { status: 400 }
    );
  }
  if (!canViewAdministrativeFields && deletionFilter !== "active") {
    return NextResponse.json(
      { error: "Only administrators can view inactive jobs." },
      { status: 403 }
    );
  }

  const search = (params.get("search") ?? "").trim();
  if (
    search.length > MAX_SEARCH_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(search)
  ) {
    return NextResponse.json(
      { error: "Enter a valid job search." },
      { status: 400 }
    );
  }

  const columns = canViewAdministrativeFields
    ? "jobcode,jobdesc,status,stamp,is_deleted"
    : "jobcode,jobdesc,status,stamp";
  const searchPattern = `%${escapeLikePattern(search)}%`;

  async function jobQuery(
    searchColumn?: "jobcode" | "jobdesc",
    applyDeletionFilter = true
  ): Promise<JobQueryResult> {
    let query = authorized.admin.from("job").select(columns);
    if (applyDeletionFilter && deletionFilter !== "all") {
      query = query.eq("is_deleted", deletionFilter === "inactive");
    }
    if (search && searchColumn) {
      query = query.ilike(searchColumn, searchPattern);
    }
    return query.order("jobcode", { ascending: true });
  }

  let results: JobQueryResult[];
  try {
    results = search
      ? await Promise.all([
          jobQuery("jobcode"),
          jobQuery("jobdesc"),
        ])
      : [await jobQuery()];
  } catch (error) {
    console.error("Job list query failed:", {
      code:
        typeof error === "object" && error !== null &&
        "code" in error && typeof error.code === "string"
          ? error.code
          : "unknown",
    });
    return NextResponse.json(
      { error: "Unable to load jobs. Please try again." },
      { status: 503 }
    );
  }

  const failedResult = results.find(
    (result) => result.error !== null || !Array.isArray(result.data)
  );
  if (failedResult) {
    console.error("Job list query failed:", {
      code: failedResult.error?.code ?? "invalid_result",
    });
    return NextResponse.json(
      { error: "Unable to load jobs. Please try again." },
      { status: 503 }
    );
  }

  const jobs = new Map<string, JobRow>();
  for (const result of results) {
    for (const row of result.data ?? []) {
      const job = projectJob(row, canViewAdministrativeFields);
      if (!job) {
        console.error("Job list query returned an invalid row.");
        return NextResponse.json(
          { error: "Unable to load jobs. Please try again." },
          { status: 503 }
        );
      }
      jobs.set(job.job_code, job);
    }
  }

  let counts: { active: number; inactive: number; all: number } | undefined;
  if (canViewAdministrativeFields) {
    let countResults: JobQueryResult[];
    try {
      countResults = search
        ? await Promise.all([
            jobQuery("jobcode", false),
            jobQuery("jobdesc", false),
          ])
        : [await jobQuery(undefined, false)];
    } catch (error) {
      console.error("Job count query failed:", {
        code:
          typeof error === "object" && error !== null &&
          "code" in error && typeof error.code === "string"
            ? error.code
            : "unknown",
      });
      return NextResponse.json(
        { error: "Unable to load jobs. Please try again." },
        { status: 503 }
      );
    }

    const countFailedResult = countResults.find(
      (result) => result.error !== null || !Array.isArray(result.data)
    );
    if (countFailedResult) {
      console.error("Job count query failed:", {
        code: countFailedResult.error?.code ?? "invalid_result",
      });
      return NextResponse.json(
        { error: "Unable to load jobs. Please try again." },
        { status: 503 }
      );
    }

    const countedJobs = new Map<string, unknown>();
    for (const result of countResults) {
      for (const row of result.data ?? []) {
        if (isRecord(row) && typeof row.jobcode === "string") {
          countedJobs.set(row.jobcode, row);
        }
      }
    }
    const inactive = [...countedJobs.values()].filter((row) =>
      isRecord(row) && row.is_deleted === true
    ).length;
    const all = countedJobs.size;
    counts = { active: all - inactive, inactive, all };
  } else {
    counts = {
      active: [...jobs.values()].filter((job) =>
        job.status === "Active"
      ).length,
      inactive: 0,
      all: 0,
    };
  }

  return NextResponse.json(
    {
      jobs: [...jobs.values()].sort((left, right) =>
        left.job_code.localeCompare(right.job_code)
      ),
      counts,
    },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request) {
  const authorization = await requireJobRight("ADD_JOB");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Submit a valid job." },
      { status: 400 }
    );
  }
  if (
    !isRecord(body) ||
    Object.keys(body).length !== 2 ||
    Object.keys(body).some((key) =>
      key !== "job_code" && key !== "job_description"
    )
  ) {
    return NextResponse.json(
      { error: "Submit a valid job." },
      { status: 400 }
    );
  }

  const jobCode =
    typeof body.job_code === "string" ? body.job_code.trim() : "";
  const jobDescription =
    typeof body.job_description === "string"
      ? body.job_description.trim()
      : "";
  if (
    !jobCode ||
    characterLength(jobCode) > MAX_JOB_CODE_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(jobCode)
  ) {
    return NextResponse.json(
      { error: "Enter a Job Code of at most 5 characters." },
      { status: 400 }
    );
  }
  if (
    characterLength(jobDescription) > MAX_JOB_DESCRIPTION_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(jobDescription)
  ) {
    return NextResponse.json(
      { error: "Job Description must be at most 20 characters." },
      { status: 400 }
    );
  }
  if (!jobDescription) {
    return NextResponse.json(
      { error: "Enter a Job Description." },
      { status: 400 }
    );
  }

  const failure = await performJobAction(
    authorization,
    "ADD",
    jobCode,
    jobDescription || null
  );
  if (failure) return failure;
  return NextResponse.json({ job_code: jobCode }, { status: 201 });
}

export async function PUT(request: Request) {
  const authorization = await requireJobRight("EDIT_JOB");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Submit a valid job update." },
      { status: 400 }
    );
  }
  if (
    !isRecord(body) ||
    Object.keys(body).length !== 2 ||
    Object.keys(body).some((key) =>
      key !== "job_code" && key !== "job_description"
    )
  ) {
    return NextResponse.json(
      { error: "Submit a valid job update." },
      { status: 400 }
    );
  }

  const jobCode =
    typeof body.job_code === "string" ? body.job_code.trim() : "";
  const jobDescription =
    typeof body.job_description === "string"
      ? body.job_description.trim()
      : "";
  if (
    !jobCode ||
    characterLength(jobCode) > MAX_JOB_CODE_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(jobCode)
  ) {
    return NextResponse.json(
      { error: "Correct the Job Code and Job Description." },
      { status: 400 }
    );
  }
  if (!jobDescription) {
    return NextResponse.json(
      { error: "Enter a Job Description." },
      { status: 400 }
    );
  }
  if (
    characterLength(jobDescription) > MAX_JOB_DESCRIPTION_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(jobDescription)
  ) {
    return NextResponse.json(
      { error: "Correct the Job Code and Job Description." },
      { status: 400 }
    );
  }

  const failure = await performJobAction(
    authorization,
    "EDIT",
    jobCode,
    jobDescription || null
  );
  if (failure) return failure;
  return NextResponse.json({ job_code: jobCode });
}
