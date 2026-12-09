import { NextResponse } from "next/server";
import { requireRight } from "@/lib/require-right";
import {
  managePayment,
  restorePayment,
} from "@/lib/payment-management-api";
import { parsePaymentInput } from "@/lib/payment-validation";

type PaymentContext = {
  params: Promise<{ transno: string; paymentId: string }>;
};

function isValidTransno(value: string) {
  return /^TR\d{6}$/.test(value);
}

function isValidPaymentId(value: string) {
  return /^OR\d{6}$/.test(value);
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
          ? "Sign in to manage transaction payments."
          : status === 403
            ? "Only Admins and Superadmins may manage payments."
            : "Sales access is temporarily unavailable.",
    },
    { status }
  );
}

async function authorizePaymentManagement() {
  const authorization = await requireRight("SALES");
  if (authorization.status !== "ok") {
    return { response: authorizationError(authorization) };
  }
  if (
    authorization.role !== "Admin" &&
    authorization.role !== "Superadmin"
  ) {
    return {
      response: NextResponse.json(
        { error: "Only Admins and Superadmins may manage payments." },
        { status: 403 }
      ),
    };
  }
  return { authorization };
}

async function getPaymentIdentity(context: PaymentContext) {
  const { transno, paymentId } = await context.params;
  if (!isValidTransno(transno)) {
    return {
      response: NextResponse.json(
        { error: "Enter a valid Sales transaction number." },
        { status: 400 }
      ),
    };
  }
  if (!isValidPaymentId(paymentId)) {
    return {
      response: NextResponse.json(
        { error: "Enter a valid payment ID." },
        { status: 400 }
      ),
    };
  }
  return { transno, paymentId };
}

export async function PUT(request: Request, context: PaymentContext) {
  const access = await authorizePaymentManagement();
  if ("response" in access) return access.response;

  const identity = await getPaymentIdentity(context);
  if ("response" in identity) return identity.response;

  let body: unknown;
  try {
    body = await request.json();
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof TypeError) {
      return NextResponse.json(
        { error: "Submit valid payment details." },
        { status: 400 }
      );
    }
    throw error;
  }

  const parsed = parsePaymentInput(body);
  if (!parsed.input) {
    return NextResponse.json(
      {
        error: "Correct the payment fields and try again.",
        ...(Object.keys(parsed.fieldErrors).length > 0
          ? { fieldErrors: parsed.fieldErrors }
          : {}),
      },
      { status: 400 }
    );
  }

  return managePayment(
    access.authorization,
    "EDIT",
    identity.transno,
    identity.paymentId,
    parsed.input
  );
}

export async function DELETE(_request: Request, context: PaymentContext) {
  const access = await authorizePaymentManagement();
  if ("response" in access) return access.response;

  const identity = await getPaymentIdentity(context);
  if ("response" in identity) return identity.response;

  return managePayment(
    access.authorization,
    "DELETE",
    identity.transno,
    identity.paymentId,
    null
  );
}

export async function PATCH(_request: Request, context: PaymentContext) {
  const access = await authorizePaymentManagement();
  if ("response" in access) return access.response;

  const identity = await getPaymentIdentity(context);
  if ("response" in identity) return identity.response;

  return restorePayment(
    access.authorization,
    identity.transno,
    identity.paymentId
  );
}
