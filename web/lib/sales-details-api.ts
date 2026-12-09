import { NextResponse } from "next/server";
import type { requireRight } from "@/lib/require-right";

type AuthorizedAccess = Extract<
  Awaited<ReturnType<typeof requireRight>>,
  { status: "ok" }
>;

type SaleDetailOperation = "ADD" | "EDIT" | "DELETE";

function errorCode(error: unknown) {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : "unknown";
}

export function salesDetailAuthorizationError(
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
          ? "Sign in to manage Sale Details."
          : status === 403
            ? "You do not have permission for this Sale Detail action."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

function mutationError(error: unknown, operation: SaleDetailOperation) {
  const code = errorCode(error);
  if (code === "P0001") {
    return NextResponse.json(
      {
        error:
          "No applicable historical price exists for this Product on the Sales Date.",
      },
      { status: 400 }
    );
  }
  if (code === "23505") {
    return NextResponse.json(
      { error: "This Product already exists on the Sale." },
      { status: 409 }
    );
  }
  if (code === "23503") {
    return NextResponse.json(
      { error: "Select an active Product for this Sale Detail." },
      { status: 400 }
    );
  }
  if (code === "55000") {
    return NextResponse.json(
      { error: "Sale Details cannot be changed for an inactive Sale." },
      { status: 409 }
    );
  }
  if (code === "P0002") {
    return NextResponse.json(
      { error: "The active Sale or Sale Detail could not be found." },
      { status: 404 }
    );
  }
  if (code === "22023" || code === "23514") {
    return NextResponse.json(
      { error: "Correct the Sale Detail fields and try again." },
      { status: 400 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "You do not have permission for this Sale Detail action." },
      { status: 403 }
    );
  }

  console.error(`Sales Detail ${operation.toLowerCase()} RPC failed:`, { code });
  return NextResponse.json(
    {
      error:
        operation === "ADD"
          ? "Unable to add this Sale Detail. Please try again."
          : operation === "EDIT"
            ? "Unable to save this Sale Detail. Please try again."
            : "Unable to delete this Sale Detail. Please try again.",
    },
    { status: 503 }
  );
}

export async function mutateSaleDetail(
  authorization: AuthorizedAccess,
  operation: SaleDetailOperation,
  transno: string,
  oldProdcode: string | null,
  newProdcode: string | null,
  quantity: string | null
) {
  if (!authorization.authUserId) {
    console.error("Sales Detail mutation denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Sales access is temporarily unavailable." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_sales_detail", {
      p_action: operation,
      p_transno: transno,
      p_old_prodcode: oldProdcode,
      p_new_prodcode: newProdcode,
      p_quantity: quantity,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return mutationError(error, operation);
  }

  if (result.error) {
    return mutationError(result.error, operation);
  }
  if (result.data === false) {
    return NextResponse.json(
      { error: "The active Sale Detail could not be found." },
      { status: 404 }
    );
  }
  if (result.data !== true) {
    console.error("Sales Detail mutation RPC returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to change this Sale Detail. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    { success: true },
    { status: operation === "ADD" ? 201 : 200 }
  );
}

export async function restoreSaleDetail(
  authorization: AuthorizedAccess,
  transno: string,
  prodcode: string
) {
  if (!authorization.authUserId) {
    console.error("Sales Detail restore denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Sales access is temporarily unavailable." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("restore_sales_detail", {
      p_transno: transno,
      p_prodcode: prodcode,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return restoreError(error);
  }

  if (result.error) return restoreError(result.error);
  if (result.data === false) {
    return NextResponse.json(
      { error: "The inactive Sale Detail could not be found." },
      { status: 404 }
    );
  }
  if (result.data !== true) {
    console.error("Sales Detail restore RPC returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to restore this Sale Detail. Please try again." },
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
          "Sale Detail restore is unavailable. Ask an administrator to verify that migration 054_sales_restore.sql is installed and the database API schema cache is current.",
      },
      { status: 503 }
    );
  }
  if (code === "P0002") {
    return NextResponse.json(
      { error: "The inactive Sale Detail could not be found." },
      { status: 404 }
    );
  }
  if (code === "55000") {
    return NextResponse.json(
      { error: "Restore the Sale before restoring its details." },
      { status: 409 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "Only an Admin or Superadmin can restore Sale Details." },
      { status: 403 }
    );
  }

  console.error("Sales Detail restore RPC failed:", { code });
  return NextResponse.json(
    { error: "Unable to restore this Sale Detail. Please try again." },
    { status: 503 }
  );
}

export async function readSaleDetailBody(request: Request) {
  try {
    return { body: await request.json(), error: null };
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return { body: null, error: "Submit valid Sale Detail data." };
    }
    throw error;
  }
}

export function parseSaleDetailKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const productId = value.trim();
  return productId &&
    Array.from(productId).length <= 6 &&
    !productId.includes("\u0000")
    ? productId
    : null;
}
