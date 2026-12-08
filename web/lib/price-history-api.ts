import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";

type AuthorizedAccess = Extract<
  Awaited<ReturnType<typeof requireRight>>,
  { status: "ok" }
>;

type PriceHistoryOperation = "ADD" | "EDIT" | "DELETE" | "RESTORE";

type PriceHistoryMutation = {
  p_action: PriceHistoryOperation;
  p_prodcode: string;
  p_old_effdate: string | null;
  p_new_effdate: string | null;
  p_unitprice: string | null;
  p_actor_auth_user_id: string;
};

function errorCode(error: unknown) {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : "unknown";
}

export function priceHistoryAuthorizationError(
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
          ? "Sign in to manage Price History."
          : status === 403
            ? "You do not have permission to manage Price History."
            : "Price History access is temporarily unavailable.",
    },
    { status }
  );
}

function mutationError(error: unknown, operation: PriceHistoryOperation) {
  const code = errorCode(error);
  if (code === "23505") {
    return NextResponse.json(
      { error: "A Price History record already exists for that effective date." },
      { status: 409 }
    );
  }
  if (code === "22023" || code === "23514") {
    return NextResponse.json(
      { error: "Submit a valid Price History change." },
      { status: 400 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "You do not have permission to change this Price History record." },
      { status: 403 }
    );
  }
  if (code === "23503") {
    return NextResponse.json(
      { error: "The selected product could not be found." },
      { status: 404 }
    );
  }

  console.error(`Price History ${operation.toLowerCase()} RPC failed:`, { code });
  return NextResponse.json(
    {
      error:
        operation === "ADD"
          ? "Unable to add this Price History record. Please try again."
          : operation === "EDIT"
            ? "Unable to save this Price History record. Please try again."
            : operation === "DELETE"
              ? "Unable to delete this Price History record. Please try again."
              : "Unable to restore this Price History record. Please try again.",
    },
    { status: 503 }
  );
}

export async function mutatePriceHistory(
  authorization: AuthorizedAccess,
  operation: PriceHistoryOperation,
  prodcode: string,
  oldEffdate: string | null,
  newEffdate: string | null,
  unitprice: string | null
) {
  if (!authorization.authUserId) {
    console.error("Price History mutation denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Price History access is temporarily unavailable." },
      { status: 503 }
    );
  }

  const args: PriceHistoryMutation = {
    p_action: operation,
    p_prodcode: prodcode,
    p_old_effdate: oldEffdate,
    p_new_effdate: newEffdate,
    p_unitprice: unitprice,
    p_actor_auth_user_id: authorization.authUserId,
  };

  let result;
  try {
    result = await authorization.admin.rpc("manage_price_history", args);
  } catch (error) {
    return mutationError(error, operation);
  }

  if (result.error) {
    return mutationError(result.error, operation);
  }
  if (result.data === false) {
    return NextResponse.json(
      {
        error:
          operation === "DELETE"
            ? "Price History record not found or is no longer active."
            : operation === "RESTORE"
              ? "Price History record not found or is no longer inactive."
              : "Price History record could not be found.",
      },
      { status: 404 }
    );
  }
  if (result.data !== true) {
    console.error("Price History mutation RPC returned an invalid result.");
    return NextResponse.json(
      { error: "Unable to change this Price History record. Please try again." },
      { status: 503 }
    );
  }

  return NextResponse.json(
    { success: true },
    { status: operation === "ADD" ? 201 : 200 }
  );
}
