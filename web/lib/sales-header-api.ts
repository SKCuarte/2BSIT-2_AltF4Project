import { NextResponse } from "next/server";
import type { requireRight } from "@/lib/require-right";
import type { SaleHeaderInput } from "@/lib/sales-header";

type AuthorizedAccess = Extract<
  Awaited<ReturnType<typeof requireRight>>,
  { status: "ok" }
>;

type SaleHeaderOperation = "EDIT" | "DELETE";

function errorCode(error: unknown) {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : "unknown";
}

export function saleHeaderAuthorizationError(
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
          ? "Sign in to manage sales."
          : status === 403
            ? "You do not have permission for this Sales action."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

function mutationError(error: unknown, operation: SaleHeaderOperation) {
  const code = errorCode(error);
  if (code === "23503") {
    return NextResponse.json(
      { error: "Select an active customer and employee." },
      { status: 400 }
    );
  }
  if (code === "P0002") {
    return NextResponse.json(
      { error: "The active Sale could not be found." },
      { status: 404 }
    );
  }
  if (code === "55000") {
    return NextResponse.json(
      { error: "The inactive Sale cannot be changed." },
      { status: 409 }
    );
  }
  if (code === "22023" || code === "23514") {
    return NextResponse.json(
      { error: "Correct the Sales header fields and try again." },
      { status: 400 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "You do not have permission for this Sales action." },
      { status: 403 }
    );
  }

  console.error(`Sales header ${operation.toLowerCase()} RPC failed:`, { code });
  return NextResponse.json(
    {
      error:
        operation === "EDIT"
          ? "Unable to update this sale. Please try again."
          : "Unable to delete this sale. Please try again.",
    },
    { status: 503 }
  );
}

export async function mutateSaleHeader(
  authorization: AuthorizedAccess,
  operation: SaleHeaderOperation,
  transno: string,
  input: SaleHeaderInput | null
) {
  if (!authorization.authUserId) {
    console.error("Sales header mutation denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Sales access is temporarily unavailable." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_sales_header", {
      p_action: operation,
      p_transno: transno,
      p_salesdate: input?.sales_date ?? null,
      p_custno: input?.customer_id ?? null,
      p_empno: input?.employee_id ?? null,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return mutationError(error, operation);
  }

  if (result.error) return mutationError(result.error, operation);
  if (result.data === false) {
    return NextResponse.json(
      { error: "The active Sale could not be found." },
      { status: 404 }
    );
  }
  if (result.data !== true) {
    console.error("Sales header mutation RPC returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to change this sale. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ success: true });
}

export async function restoreSaleHeader(
  authorization: AuthorizedAccess,
  transno: string
) {
  if (!authorization.authUserId) {
    console.error("Sales header restore denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Sales access is temporarily unavailable." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("restore_sales_header", {
      p_transno: transno,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return restoreError(error);
  }

  if (result.error) return restoreError(result.error);
  if (result.data === false) {
    return NextResponse.json(
      { error: "The inactive Sale could not be found." },
      { status: 404 }
    );
  }
  if (result.data !== true) {
    console.error("Sales header restore RPC returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to restore this sale. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json({ success: true });
}

function restoreError(error: unknown) {
  const code = errorCode(error);
  if (code === "PGRST202" || code === "42883") {
    return NextResponse.json(
      {
        error:
          "Sales restore is unavailable. Ask an administrator to verify that migration 053_sales_restore.sql is installed and the database API schema cache is current.",
      },
      { status: 503 }
    );
  }
  if (code === "P0002") {
    return NextResponse.json(
      { error: "The inactive Sale could not be found." },
      { status: 404 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "Only an Admin or Superadmin can restore sales." },
      { status: 403 }
    );
  }

  console.error("Sales header restore RPC failed:", { code });
  return NextResponse.json(
    { error: "Unable to restore this sale. Please try again." },
    { status: 503 }
  );
}

export async function readSaleHeaderBody(request: Request) {
  try {
    return { body: await request.json(), error: null };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return { body: null, error: "Submit valid Sales header data." };
    }
    throw error;
  }
}
