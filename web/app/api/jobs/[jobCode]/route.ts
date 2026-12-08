import { NextResponse } from "next/server";
import { requireJobRight } from "@/lib/require-right";

type JobRouteContext = {
  params: Promise<{ jobCode: string }>;
};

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
          ? "Sign in to change jobs."
          : status === 403
            ? "You do not have permission to change jobs."
            : "Job access is temporarily unavailable.",
    },
    { status }
  );
}

async function getJobCode(context: JobRouteContext) {
  const code = (await context.params).jobCode.trim();
  if (
    !code ||
    Array.from(code).length > 5 ||
    /[\u0000-\u001f\u007f]/.test(code)
  ) {
    return null;
  }
  return code;
}

function mutationDatabaseError(action: "DELETE" | "RESTORE", error: unknown) {
  const code =
    typeof error === "object" && error !== null &&
    "code" in error && typeof error.code === "string"
      ? error.code
      : "unknown";
  const message =
    typeof error === "object" && error !== null &&
    "message" in error && typeof error.message === "string"
      ? error.message
      : "";

  if (
    action === "DELETE" &&
    code === "P0001" &&
    /(?:Job|job).*active Job History|active related record/i.test(message)
  ) {
    return NextResponse.json(
      { error: "This job has active Job History records and cannot be deleted." },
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
    { error: "Unable to update this job. Please try again or contact support." },
    { status: 503 }
  );
}

async function performJobTransition(
  authorization: Extract<
    Awaited<ReturnType<typeof requireJobRight>>,
    { status: "ok" }
  >,
  action: "DELETE" | "RESTORE",
  jobCode: string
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
      p_jobdesc: null,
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
          action === "DELETE"
            ? "Job not found or is no longer active."
            : "Job not found or is no longer inactive.",
      },
      { status: 404 }
    );
  }
  return null;
}

export async function DELETE(
  _request: Request,
  context: JobRouteContext
) {
  const authorization = await requireJobRight("DELETE_JOB");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  const jobCode = await getJobCode(context);
  if (!jobCode) {
    return NextResponse.json(
      { error: "Enter a valid Job Code." },
      { status: 400 }
    );
  }
  const failure = await performJobTransition(
    authorization,
    "DELETE",
    jobCode
  );
  if (failure) return failure;
  return NextResponse.json({ job_code: jobCode });
}

export async function PATCH(
  request: Request,
  context: JobRouteContext
) {
  const authorization = await requireJobRight("DELETE_JOB");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return NextResponse.json(
      { error: "Only administrators can restore jobs." },
      { status: 403 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Submit a valid restore request." },
      { status: 400 }
    );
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

  const jobCode = await getJobCode(context);
  if (!jobCode) {
    return NextResponse.json(
      { error: "Enter a valid Job Code." },
      { status: 400 }
    );
  }
  const failure = await performJobTransition(
    authorization,
    "RESTORE",
    jobCode
  );
  if (failure) return failure;
  return NextResponse.json({ job_code: jobCode });
}
