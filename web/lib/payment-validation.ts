export type PaymentInput = {
  payment_date: string;
  payment_amount: string;
};

export type PaymentInputResult = {
  input: PaymentInput | null;
  fieldErrors: Partial<Record<keyof PaymentInput, string>>;
};

const MAX_PAYMENT_HUNDREDTHS = BigInt("9999999999");

export function parsePaymentInput(value: unknown): PaymentInputResult {
  const fieldErrors: PaymentInputResult["fieldErrors"] = {};
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).some(
      (key) => key !== "payment_date" && key !== "payment_amount"
    )
  ) {
    return { input: null, fieldErrors };
  }

  const body = value as Record<string, unknown>;
  let paymentDate = "";
  if (
    typeof body.payment_date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(body.payment_date)
  ) {
    fieldErrors.payment_date = "Enter a valid payment date.";
  } else {
    const parsedDate = new Date(`${body.payment_date}T00:00:00.000Z`);
    if (
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 10) !== body.payment_date
    ) {
      fieldErrors.payment_date = "Enter a valid payment date.";
    } else {
      paymentDate = body.payment_date;
    }
  }

  let paymentAmount = "";
  if (
    typeof body.payment_amount !== "string" ||
    !/^\d+(?:\.\d{1,2})?$/.test(body.payment_amount.trim())
  ) {
    fieldErrors.payment_amount =
      "Enter a valid amount with up to two decimal places.";
  } else {
    const [whole, fraction = ""] = body.payment_amount.trim().split(".");
    const amountHundredths =
      BigInt(whole) * BigInt(100) + BigInt(fraction.padEnd(2, "0") || "0");
    if (amountHundredths <= BigInt(0)) {
      fieldErrors.payment_amount = "Payment amount must be greater than zero.";
    } else if (amountHundredths > MAX_PAYMENT_HUNDREDTHS) {
      fieldErrors.payment_amount =
        "Payment amount exceeds the supported maximum.";
    } else {
      paymentAmount =
        `${BigInt(whole)}.${fraction.padEnd(2, "0") || "00"}`;
    }
  }

  if (Object.keys(fieldErrors).length > 0) {
    return { input: null, fieldErrors };
  }
  return {
    input: { payment_date: paymentDate, payment_amount: paymentAmount },
    fieldErrors,
  };
}

function parseHundredths(value: string | number | null): bigint | null {
  if (value === null) return null;
  const text = String(value);
  const match = text.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  return BigInt(match[1]) * BigInt(100) +
    BigInt((match[2] ?? "").padEnd(2, "0") || "0");
}

function formatHundredths(value: bigint): string {
  return `${value / BigInt(100)}.${String(value % BigInt(100)).padStart(2, "0")}`;
}

export function summarizePayments(
  saleTotal: string | number | null,
  payments: readonly {
    payment_amount: string | number | null;
    status: string;
  }[]
) {
  let activePayments = BigInt(0);
  let unresolvedActiveAmount = false;
  for (const payment of payments) {
    if (payment.status !== "Active") continue;
    const amount = parseHundredths(payment.payment_amount);
    if (amount === null) {
      unresolvedActiveAmount = true;
      continue;
    }
    activePayments += amount;
  }

  const total = saleTotal === null ? null : parseHundredths(saleTotal);
  const unresolved = total === null || unresolvedActiveAmount;
  const activePaymentsDisplay = unresolvedActiveAmount
    ? null
    : formatHundredths(activePayments);
  const balance = unresolved
    ? null
    : formatHundredths(total! - activePayments);

  return {
    sale_total: total === null ? null : formatHundredths(total),
    total_active_payments: activePaymentsDisplay,
    remaining_balance: balance,
    unresolved_active_amount: unresolvedActiveAmount,
  };
}
