import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const sourcePath = fileURLToPath(new URL("./payment-validation.ts", import.meta.url));
const javascript = ts.transpileModule(readFileSync(sourcePath, "utf8"), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
  fileName: sourcePath,
}).outputText;
const loaded = { exports: {} };
new Function("require", "module", "exports", javascript)(
  require,
  loaded,
  loaded.exports
);
const { parsePaymentInput, summarizePayments } = loaded.exports;

test("payment input requires a valid date and positive NUMERIC(10,2) amount", () => {
  assert.deepEqual(parsePaymentInput({
    payment_date: "2026-03-04",
    payment_amount: "12.5",
  }), {
    input: { payment_date: "2026-03-04", payment_amount: "12.50" },
    fieldErrors: {},
  });
  assert.equal(parsePaymentInput({
    payment_date: "2026-02-30",
    payment_amount: "1.00",
  }).fieldErrors.payment_date !== undefined, true);
  assert.equal(parsePaymentInput({
    payment_date: "2026-03-04",
    payment_amount: "",
  }).fieldErrors.payment_amount !== undefined, true);
  assert.equal(parsePaymentInput({
    payment_date: "2026-03-04",
    payment_amount: "0",
  }).fieldErrors.payment_amount !== undefined, true);
  assert.equal(parsePaymentInput({
    payment_date: "2026-03-04",
    payment_amount: "1.001",
  }).fieldErrors.payment_amount !== undefined, true);
  assert.equal(parsePaymentInput({
    payment_date: "2026-03-04",
    payment_amount: "100000000.00",
  }).fieldErrors.payment_amount !== undefined, true);
  assert.equal(parsePaymentInput({
    payment_date: "2026-03-04",
    payment_amount: "99999999.99",
  }).input.payment_amount, "99999999.99");
});

test("payment input rejects missing, non-object, and caller-supplied identity fields", () => {
  assert.equal(parsePaymentInput(undefined).input, null);
  assert.equal(parsePaymentInput(null).input, null);
  assert.equal(parsePaymentInput({
    payment_date: "2026-03-04",
    payment_amount: "1.00",
    transno: "TR000001",
  }).input, null);
});

test("balance counts active linked amounts, excludes inactive amounts, and preserves overpayment", () => {
  assert.deepEqual(summarizePayments("100.00", [
    { payment_amount: "125.00", status: "Active" },
    { payment_amount: "20.00", status: "Inactive" },
  ]), {
    sale_total: "100.00",
    total_active_payments: "125.00",
    remaining_balance: "-25.00",
    unresolved_active_amount: false,
  });
});

test("balance is unresolved if an active payment amount is unavailable", () => {
  assert.deepEqual(summarizePayments("100.00", [
    { payment_amount: null, status: "Active" },
  ]), {
    sale_total: "100.00",
    total_active_payments: null,
    remaining_balance: null,
    unresolved_active_amount: true,
  });
});
