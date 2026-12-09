import { NextResponse } from "next/server";
import { requireJobHistoryOptionsRight } from "@/lib/require-right";

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireJobHistoryOptionsRight>>,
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
          ? "Sign in to add Job History."
          : status === 403
            ? "You do not have permission to add Job History."
            : "Job History access is temporarily unavailable.",
    },
    { status }
  );
}

export async function GET() {
  const authorization = await requireJobHistoryOptionsRight();
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  try {
    const [jobResult, departmentResult] = await Promise.all([
      authorization.admin
        .from("job")
        .select("jobcode,jobdesc")
        .eq("status", "Active")
        .eq("is_deleted", false)
        .order("jobcode", { ascending: true }),
      authorization.admin
        .from("department")
        .select("deptcode,deptname")
        .eq("is_deleted", false)
        .order("deptcode", { ascending: true }),
    ]);

    if (jobResult.error || departmentResult.error) {
      console.error("Job History option query failed:", {
        code: jobResult.error?.code ?? departmentResult.error?.code ?? "unknown",
      });
      return NextResponse.json(
        { error: "Unable to load Job History options. Please try again." },
        { status: 503 }
      );
    }

    if (!Array.isArray(jobResult.data) || !Array.isArray(departmentResult.data)) {
      console.error("Job History option query returned an invalid result.");
      return NextResponse.json(
        { error: "Unable to load Job History options. Please try again." },
        { status: 503 }
      );
    }

    const jobs = jobResult.data.flatMap((row) =>
      row &&
      typeof row.jobcode === "string" &&
      (typeof row.jobdesc === "string" || row.jobdesc === null)
        ? [{
            job_code: row.jobcode,
            description: row.jobdesc ?? "",
          }]
        : []
    );
    const departments = departmentResult.data.flatMap((row) =>
      row &&
      typeof row.deptcode === "string" &&
      (typeof row.deptname === "string" || row.deptname === null)
        ? [{
            department_code: row.deptcode,
            name: row.deptname ?? "",
          }]
        : []
    );

    if (
      jobs.length !== jobResult.data.length ||
      departments.length !== departmentResult.data.length
    ) {
      console.error("Job History option query returned invalid rows.");
      return NextResponse.json(
        { error: "Unable to load Job History options. Please try again." },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { jobs, departments },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    console.error("Job History option query failed:", {
      code:
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        typeof error.code === "string"
          ? error.code
          : "query_exception",
    });
    return NextResponse.json(
      { error: "Unable to load Job History options. Please try again." },
      { status: 503 }
    );
  }
}
