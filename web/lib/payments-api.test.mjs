import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

function loadTypeScript(filePath, imports) {
  const javascript = ts.transpileModule(readFileSync(filePath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filePath,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", javascript)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

const validation = loadTypeScript(
  fileURLToPath(new URL("./payment-validation.ts", import.meta.url)),
  {}
);
let authorization;
const routes = loadTypeScript(
  fileURLToPath(new URL("../app/api/sales/[transno]/payments/route.ts", import.meta.url)),
  {
    "next/server": { NextResponse: { json: (body, init) => Response.json(body, init) } },
    "@/lib/require-right": {
      requireRight: async () => authorization,
    },
    "@/lib/payment-validation": validation,
  }
);

function createAdmin({
  rows = {},
  balance = {
    transno: "TR000001",
    sale_total: "100.00",
    total_active_payments: "0.00",
    outstanding_balance: "100.00",
    unresolved_price_line_count: 0,
    unresolved_active_payment_count: 0,
  },
  recordPaymentError = null,
  paymentResult = {
    orno: "OR000166",
    transno: "TR000001",
    paydate: "2026-03-04",
    amount: "12.50",
    replayed: false,
  },
} = {}) {
  const calls = [];
  const rpcCalls = [];
  const rowsWithBalance = {
    ...rows,
    sales_transaction_balances: [balance],
  };
  const admin = {
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      if (recordPaymentError) {
        return { data: null, error: recordPaymentError };
      }
      return { data: paymentResult, error: null };
    },
    from(table) {
      const call = { table, columns: "", filters: [], orders: [] };
      calls.push(call);
      const query = {
        select(columns) {
          call.columns = columns;
          return query;
        },
        eq(column, value) {
          call.filters.push((row) => row[column] === value);
          return query;
        },
        order(column, options) {
          call.orders.push([column, options]);
          return query;
        },
        maybeSingle() {
          const result = selectRows(call, rowsWithBalance);
          return Promise.resolve({ data: result[0] ?? null, error: null });
        },
        then(resolve, reject) {
          let result = selectRows(call, rowsWithBalance);
          for (const [column, options] of call.orders) {
            result = result.sort((left, right) => {
              const comparison = String(left[column]).localeCompare(String(right[column]));
              return options.ascending === false ? -comparison : comparison;
            });
          }
          return Promise.resolve({ data: result, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return { admin, calls, rpcCalls };
}

function selectRows(call, rows) {
  return (rows[call.table] ?? [])
    .filter((row) => call.filters.every((filter) => filter(row)))
    .map((row) =>
      Object.fromEntries(
        call.columns.split(",").map((column) => [column, row[column]])
      )
    );
}

function authorize(role = "Admin", status = "ok", options = {}) {
  const state = createAdmin(options);
  authorization = status === "ok"
    ? {
        status,
        role,
        authUserId: "00000000-0000-4000-8000-000000000021",
        admin: state.admin,
      }
    : { status };
  return state;
}

function context(transno = "TR000001") {
  return { params: Promise.resolve({ transno }) };
}

function paymentRequest(amount = "12.50", date = "2026-03-04", key =
  "00000000-0000-4000-8000-000000000099") {
  return new Request("http://localhost/api/sales/TR000001/payments", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify({
      payment_date: date,
      payment_amount: amount,
    }),
  });
}

test("Admin and Superadmin may submit a payment through the route-bound transaction", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const state = authorize(role);
    const response = await routes.POST(paymentRequest(), context());
    assert.equal(response.status, 201);
    assert.equal(state.rpcCalls.length, 1);
    assert.deepEqual(state.rpcCalls[0], {
      name: "record_payment",
      args: {
        p_transno: "TR000001",
        p_paydate: "2026-03-04",
        p_amount: "12.50",
        p_actor_auth_user_id: "00000000-0000-4000-8000-000000000021",
        p_request_id: "00000000-0000-4000-8000-000000000099",
      },
    });
  }
});

test("ordinary Users and unauthorized callers cannot record payments", async () => {
  const user = authorize("User");
  assert.equal((await routes.POST(paymentRequest(), context())).status, 403);
  assert.equal(user.rpcCalls.length, 0);

  authorize("User", "forbidden");
  assert.equal((await routes.GET(new Request("http://localhost"), context())).status, 403);
});

test("missing and invalid payment amounts are rejected before the RPC", async () => {
  const state = authorize();
  for (const body of [
    { payment_date: "2026-03-04" },
    { payment_date: "2026-03-04", payment_amount: "" },
    { payment_date: "2026-03-04", payment_amount: "0" },
    { payment_date: "2026-03-04", payment_amount: "100000000.00" },
  ]) {
    const response = await routes.POST(
      new Request("http://localhost/api/sales/TR000001/payments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": "00000000-0000-4000-8000-000000000099",
        },
        body: JSON.stringify(body),
      }),
      context()
    );
    assert.equal(response.status, 400);
  }
  assert.equal(state.rpcCalls.length, 0);
});

test("missing payment RPC returns an actionable deployment error", async () => {
  for (const code of ["PGRST202", "42883"]) {
    const state = authorize("Admin", "ok", {
      recordPaymentError: { code },
    });
    const response = await routes.POST(paymentRequest(), context());
    const result = await response.json();

    assert.equal(response.status, 503);
    assert.match(result.error, /migration 053_record_payment\.sql/);
    assert.match(result.error, /schema cache/);
    assert.equal(state.rpcCalls.length, 1);
  }
});

test("payment history includes inactive rows but excludes deleted and unlinked rows from the balance", async () => {
  const state = authorize("User", "ok", {
    rows: {
      sales_active: [{
        transno: "TR000001",
        salesdate: "2026-03-01",
        custno: "CU000001",
        status: "Active",
        is_deleted: false,
      }],
      customer: [{
        custno: "CU000001",
        custname: "Example Customer",
        payterm: "COD",
        status: "Active",
      }],
      payment: [
        {
          orno: "OR000166",
          paydate: "2026-03-04",
          amount: "125.00",
          transno: "TR000001",
          status: "Active",
          is_deleted: false,
        },
        {
          orno: "OR000167",
          paydate: "2026-03-03",
          amount: "20.00",
          transno: "TR000001",
          status: "Inactive",
          is_deleted: false,
        },
        {
          orno: "OR000168",
          paydate: "2026-03-02",
          amount: "50.00",
          transno: "TR000001",
          status: "Active",
          is_deleted: true,
        },
        {
          orno: "OR000169",
          paydate: "2026-03-02",
          amount: "3.00",
          transno: "TR000002",
          status: "Active",
          is_deleted: false,
        },
      ],
    },
    balance: {
      transno: "TR000001",
      sale_total: "100.00",
      total_active_payments: "125.00",
      outstanding_balance: "-25.00",
      unresolved_price_line_count: 0,
      unresolved_active_payment_count: 0,
    },
  });

  const response = await routes.GET(new Request("http://localhost"), context());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.payments.map((payment) => payment.payment_id), [
    "OR000166",
    "OR000167",
  ]);
  assert.equal(body.balance.total_active_payments, "125.00");
  assert.equal(body.balance.remaining_balance, "-25.00");
  assert.equal(body.sale.customer_name, "Example Customer");
  assert.equal(state.rpcCalls.length, 0);
  assert.equal(
    state.calls.find((call) => call.table === "payment").filters.length,
    2
  );
});

test("Admin payment history includes soft-deleted payments without changing balance totals", async () => {
  const state = authorize("Admin", "ok", {
    rows: {
      sales: [{
        transno: "TR000001",
        salesdate: "2026-03-01",
        custno: "CU000001",
        status: "Active",
        is_deleted: false,
      }],
      customer: [{
        custno: "CU000001",
        custname: "Example Customer",
        payterm: "COD",
        status: "Active",
      }],
      payment: [
        {
          orno: "OR000166",
          paydate: "2026-03-04",
          amount: "20.00",
          transno: "TR000001",
          status: "Active",
          is_deleted: false,
        },
        {
          orno: "OR000167",
          paydate: "2026-03-03",
          amount: "50.00",
          transno: "TR000001",
          status: "Inactive",
          is_deleted: true,
        },
      ],
    },
    balance: {
      transno: "TR000001",
      sale_total: "100.00",
      total_active_payments: "20.00",
      outstanding_balance: "80.00",
      unresolved_price_line_count: 0,
      unresolved_active_payment_count: 0,
    },
  });

  const response = await routes.GET(new Request("http://localhost"), context());
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.deepEqual(body.payments.map((payment) => payment.payment_id), [
    "OR000166",
    "OR000167",
  ]);
  assert.equal(body.payments.some((payment) => Object.hasOwn(payment, "is_deleted")), false);
  assert.equal(body.balance.total_active_payments, "20.00");
  assert.equal(body.balance.remaining_balance, "80.00");
  assert.equal(
    state.calls.find((call) => call.table === "payment").filters.length,
    1
  );
});

test("idempotent retries forward the same request key and return the recorded payment", async () => {
  const state = authorize("Admin", "ok", {
    paymentResult: {
      orno: "OR000166",
      transno: "TR000001",
      paydate: "2026-03-04",
      amount: "12.50",
      replayed: true,
    },
  });
  const response = await routes.POST(paymentRequest(), context());
  assert.equal(response.status, 200);
  assert.equal(state.rpcCalls[0].args.p_request_id, "00000000-0000-4000-8000-000000000099");
  assert.equal((await response.json()).replayed, true);
});
