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

const sampleTransactions = [
  {
    transno: "TR000001",
    salesdate: "2026-03-01",
    custno: "CU00001",
    sale_status: "Active",
    is_deleted: false,
    sale_total: "20.00",
    total_active_payments: "25.00",
    outstanding_balance: "-5.00",
    unresolved_price_line_count: 0,
    active_payment_count: 1,
    inactive_payment_count: 0,
    unresolved_active_payment_count: 0,
  },
  {
    transno: "TR000002",
    salesdate: "2026-03-02",
    custno: null,
    sale_status: "Inactive",
    is_deleted: true,
    sale_total: null,
    total_active_payments: "0.00",
    outstanding_balance: null,
    unresolved_price_line_count: 1,
    active_payment_count: 0,
    inactive_payment_count: 0,
    unresolved_active_payment_count: 0,
  },
];

const sampleCustomers = [
  {
    custno: "CU00001",
    custname: "Example Customer",
    customer_status: "Active",
    is_deleted: false,
    active_sale_count: 1,
    outstanding_balance: "-5.00",
    unresolved_sale_count: 0,
  },
  {
    custno: "CU00002",
    custname: "Inactive Customer",
    customer_status: "Inactive",
    is_deleted: true,
    active_sale_count: 0,
    outstanding_balance: "0.00",
    unresolved_sale_count: 0,
  },
];

let authorization;
const route = loadTypeScript(
  fileURLToPath(new URL("../app/api/sales/balances/route.ts", import.meta.url)),
  {
    "next/server": {
      NextResponse: { json: (body, init) => Response.json(body, init) },
    },
    "@/lib/require-right": {
      requireRight: async () => authorization,
    },
  }
);

function createAdmin({ errors = {} } = {}) {
  const calls = [];
  const data = {
    sales_transaction_balances: sampleTransactions,
    customer_sales_balances: sampleCustomers,
  };
  const admin = {
    from(view) {
      const call = {
        view,
        columns: "",
        filters: [],
        orderColumn: "",
        orderOptions: {},
        range: [0, 999],
      };
      calls.push(call);
      const query = {
        select(columns) {
          call.columns = columns;
          return query;
        },
        order(column, options) {
          call.orderColumn = column;
          call.orderOptions = options;
          return query;
        },
        range(start, end) {
          call.range = [start, end];
          return query;
        },
        eq(column, value) {
          call.filters.push((row) => row[column] === value);
          return query;
        },
        then(resolve, reject) {
          if (errors[view]) {
            return Promise.resolve({ data: null, error: errors[view] })
              .then(resolve, reject);
          }
          const [start, end] = call.range;
          const rows = data[view]
            .filter((row) => call.filters.every((filter) => filter(row)))
            .sort((left, right) =>
              String(left[call.orderColumn]).localeCompare(
                String(right[call.orderColumn])
              )
            )
            .slice(start, end + 1)
            .map((row) =>
              Object.fromEntries(
                call.columns.split(",").map((column) => [column, row[column]])
              )
            );
          return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return { admin, calls };
}

function authorize(role = "Admin", status = "ok", options = {}) {
  const state = createAdmin(options);
  authorization = status === "ok"
    ? { status, role, admin: state.admin }
    : { status };
  return state;
}

test("Admin balance reads include inactive and unresolved transactions and customers", async () => {
  const state = authorize();
  const response = await route.GET();
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(response.headers.get("Cache-Control"), "private, no-store");
  assert.deepEqual(body.transactions.map((row) => row.trans_no), [
    "TR000001",
    "TR000002",
  ]);
  assert.equal(body.transactions[0].outstanding_balance, "-5.00");
  assert.equal(body.transactions[1].sale_total, null);
  assert.equal(body.transactions[1].outstanding_balance, null);
  assert.deepEqual(body.customers.map((row) => row.customer_id), [
    "CU00001",
    "CU00002",
  ]);
  assert.equal(
    state.calls.every((call) => call.filters.length === 0),
    true
  );
});

test("User balance reads are restricted to active non-deleted rows", async () => {
  const state = authorize("User");
  const response = await route.GET();
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.transactions.map((row) => row.trans_no), ["TR000001"]);
  assert.deepEqual(body.customers.map((row) => row.customer_id), ["CU00001"]);
  assert.equal(
    state.calls.every((call) => call.filters.length === 2),
    true
  );
});

test("balance reads enforce Sales VIEW_SALE_DETAIL before querying", async () => {
  const state = authorize("User", "forbidden");
  const response = await route.GET();

  assert.equal(response.status, 403);
  assert.equal(state.calls.length, 0);
});

test("balance view errors fail closed", async () => {
  authorize("Admin", "ok", {
    errors: { customer_sales_balances: { code: "42P01" } },
  });
  const response = await route.GET();
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.match(body.error, /migration 057_application_sales_balance_views\.sql/);
});
