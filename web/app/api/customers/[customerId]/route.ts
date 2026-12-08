import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

type CustomerRouteContext = {
  params: Promise<{ customerId: string }>;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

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
          ? "Sign in to change customers."
          : status === 403
            ? "You do not have permission to change customers."
            : "Customer access is temporarily unavailable.",
    },
    { status }
  );
}

async function customerNumber(context: CustomerRouteContext) {
  const customerId = (await context.params).customerId.trim();
  if (
    !customerId ||
    Array.from(customerId).length > 10 ||
    customerId.includes("\u0000")
  ) {
    return null;
  }
  return customerId;
}

function transitionDatabaseError(operation: "deactivate" | "restore", error?: unknown) {
  const diagnostic =
    typeof error === "object" && error !== null
      ? {
          code:
            "code" in error && typeof error.code === "string"
              ? error.code
              : "unknown",
          message:
            "message" in error && typeof error.message === "string"
              ? error.message
              : "unknown",
        }
      : {
          code: "unknown",
          message: error instanceof Error ? error.message : "unknown",
        };

  if (
    operation === "deactivate" &&
    diagnostic.code === "P0001" &&
    /^Cannot delete customer row: \d+ active related record\(s\) still exist\.$/.test(
      diagnostic.message
    )
  ) {
    return NextResponse.json(
      {
        error:
          "This customer has active Sales records and cannot be deactivated until they are resolved.",
      },
      { status: 409 }
    );
  }

  console.error(`Customer ${operation} query failed:`, {
    ...diagnostic,
  });
  return NextResponse.json(
    {
      error:
        operation === "deactivate"
          ? "Unable to deactivate this customer. Please try again or contact support."
          : "Unable to restore this customer. Please try again or contact support.",
    },
    { status: 503 }
  );
}

export async function DELETE(
  _request: Request,
  context: CustomerRouteContext
) {
  const authorization = await requireRight("CUSTOMER", "DELETE");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const customerId = await customerNumber(context);
  if (!customerId) {
    return NextResponse.json(
      { error: "Enter a valid customer number." },
      { status: 400 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_customer", {
      p_action: "DELETE",
      p_custno: customerId,
      p_custname: null,
      p_address: null,
      p_payterm: null,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return transitionDatabaseError("deactivate", error);
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "You do not have permission to change customers." },
        { status: 403 }
      );
    }
    return transitionDatabaseError("deactivate", result.error);
  }
  if (result.data === null) {
    return NextResponse.json(
      { error: "Customer not found or is no longer active." },
      { status: 404 }
    );
  }
  if (!isRecord(result.data) || result.data.custno !== customerId) {
    console.error("Customer deactivate RPC returned an invalid result.");
    return transitionDatabaseError("deactivate");
  }

  return NextResponse.json({ customer_id: customerId });
}

export async function PATCH(
  request: Request,
  context: CustomerRouteContext
) {
  const authorization = await requireRight("CUSTOMER", "DELETE");
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }
  if (authorization.role !== "Admin" && authorization.role !== "Superadmin") {
    return NextResponse.json(
      { error: "Only administrators can restore customers." },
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

  const customerId = await customerNumber(context);
  if (!customerId) {
    return NextResponse.json(
      { error: "Enter a valid customer number." },
      { status: 400 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_customer", {
      p_action: "RESTORE",
      p_custno: customerId,
      p_custname: null,
      p_address: null,
      p_payterm: null,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return transitionDatabaseError("restore", error);
  }

  if (result.error) {
    if (result.error.code === "42501") {
      return NextResponse.json(
        { error: "Only administrators can restore customers." },
        { status: 403 }
      );
    }
    return transitionDatabaseError("restore", result.error);
  }
  if (result.data === null) {
    return NextResponse.json(
      { error: "Customer not found or is no longer inactive." },
      { status: 404 }
    );
  }
  if (!isRecord(result.data) || result.data.custno !== customerId) {
    console.error("Customer restore RPC returned an invalid result.");
    return transitionDatabaseError("restore");
  }

  return NextResponse.json({ customer_id: customerId });
}
