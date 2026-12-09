import { NextResponse } from "next/server";
import type { requireRight } from "@/lib/require-right";
import type { PaymentInput } from "@/lib/payment-validation";

type AuthorizedAccess = Extract<
  Awaited<ReturnType<typeof requireRight>>,
  { status: "ok" }
>;
type PaymentOperation = "EDIT" | "DELETE" | "RESTORE";

function errorCode(error: unknown) {
  return typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof error.code === "string"
    ? error.code
    : "unknown";
}

function managementError(error: unknown, operation: PaymentOperation | "RESTORE") {
  const code = errorCode(error);
  if (code === "PGRST202" || code === "42883") {
    return NextResponse.json(
      {
        error:
          "Payment management is unavailable. Ask an administrator to verify that migration 055_payment_management.sql is installed and the database API schema cache is current.",
      },
      { status: 503 }
    );
  }
  if (code === "P0002") {
    return NextResponse.json(
      {
        error: operation === "RESTORE"
          ? "The inactive payment could not be found."
          : "The active payment could not be found.",
      },
      { status: 404 }
    );
  }
  if (code === "55000") {
    return NextResponse.json(
      { error: "Payments cannot be changed for an inactive Sale." },
      { status: 409 }
    );
  }
  if (code === "42501") {
    return NextResponse.json(
      { error: "Only Admins and Superadmins may manage payments." },
      { status: 403 }
    );
  }
  if (code === "22023" || code === "22003" || code === "23514") {
    return NextResponse.json(
      { error: "Correct the payment fields and try again." },
      { status: 400 }
    );
  }

  console.error(`Payment ${operation.toLowerCase()} RPC failed:`, { code });
  return NextResponse.json(
    {
      error: operation === "EDIT"
        ? "Unable to update this payment. Please try again."
        : operation === "DELETE"
          ? "Unable to delete this payment. Please try again."
          : "Unable to restore this payment. Please try again.",
    },
    { status: 503 }
  );
}

async function callPaymentRpc(
  authorization: AuthorizedAccess,
  args: Record<string, unknown>,
  operation: PaymentOperation | "RESTORE"
) {
  if (!authorization.authUserId) {
    console.error("Payment mutation denied because actor identity is unavailable.");
    return NextResponse.json(
      { error: "Sales access is temporarily unavailable." },
      { status: 503 }
    );
  }

  let result;
  try {
    result = await authorization.admin.rpc("manage_payment", {
      ...args,
      p_actor_auth_user_id: authorization.authUserId,
    });
  } catch (error) {
    return managementError(error, operation);
  }

  if (result.error) return managementError(result.error, operation);
  if (result.data === false) {
    return NextResponse.json(
      {
        error: operation === "RESTORE"
          ? "The inactive payment could not be found."
          : "The active payment could not be found.",
      },
      { status: 404 }
    );
  }
  if (result.data !== true) {
    console.error(`Payment ${operation.toLowerCase()} RPC returned an invalid result.`);
    return NextResponse.json(
      { error: "Unable to verify the payment update. Refresh payment history." },
      { status: 503 }
    );
  }

  return NextResponse.json({ success: true });
}

export function managePayment(
  authorization: AuthorizedAccess,
  operation: PaymentOperation,
  transno: string,
  paymentId: string,
  input: PaymentInput | null
) {
  return callPaymentRpc(
    authorization,
    {
      p_action: operation,
      p_transno: transno,
      p_orno: paymentId,
      p_paydate: input?.payment_date ?? null,
      p_amount: input?.payment_amount ?? null,
    },
    operation
  );
}

export function restorePayment(
  authorization: AuthorizedAccess,
  transno: string,
  paymentId: string
) {
  return callPaymentRpc(
    authorization,
    {
      p_action: "RESTORE",
      p_transno: transno,
      p_orno: paymentId,
      p_paydate: null,
      p_amount: null,
    },
    "RESTORE",
  );
}

