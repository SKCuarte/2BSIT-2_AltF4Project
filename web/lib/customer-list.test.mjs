
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

function loadTypeScript(filePath, imports) {
  const source = readFileSync(filePath, "utf8");
  const javascript = ts.transpileModule(source, {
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

const customerList = loadTypeScript(
  fileURLToPath(new URL("./customer-list.ts", import.meta.url)),
  {}
);

function createCustomerRoute({ role = "Admin", accessStatus = "ok" } = {}) {
  const databaseCustomers = [
    {
      custno: "C-010",
      custname: "Zenith Co",
      address: "10 Oak St",
      payterms: "Net 30",
      status: "Active",
      stamp: "2026-01-01",
      is_deleted: false,
    },
    {
      custno: "C-003",
      custname: "Harbor Supply",
      address: "3 Bay St",
      payterms: "COD",
      status: "Inactive",
      stamp: "2026-01-02",
      is_deleted: false,
    },
    {
      custno: "C-002",
      custname: "Acme Harbor",
      address: "2 Bay St",
      payterms: "Net 15",
      status: "Active",
      stamp: "2026-01-03",
      is_deleted: false,
    },
  ];

  const calls = [];

  const admin = {
    from(table) {
      const call = {
        table,
        filters: [],
        searches: [],
        orders: [],
        columns: "",
      };

      calls.push(call);

      const query = {
        select(columns) {
          call.columns = columns;
          return query;
        },

        eq(column, value) {
          call.filters.push([column, value]);
          return query;
        },

        ilike(column, pattern) {
          call.searches.push([column, pattern]);
          return query;
        },

        order(column, options) {
          call.orders.push([column, options]);
          return query;
        },

        then(resolve, reject) {
          const matches = databaseCustomers.filter((customer) =>
            call.filters.every(
              ([column, value]) => customer[column] === value
            ) &&
            (
              call.searches.length === 0 ||
              call.searches.some(([column, pattern]) => {
                const keyword = pattern.slice(1, -1).toLowerCase();

                return String(customer[column] ?? "")
                  .toLowerCase()
                  .includes(keyword);
              })
            )
          );

          return Promise.resolve({
            data: matches.map((customer) =>
              Object.fromEntries(
                call.columns.split(",").map((column) => [
                  column,
                  customer[column],
                ])
              )
            ),
            error: null,
          }).then(resolve, reject);
        },
      };

      return query;
    },
  };

  const route = loadTypeScript(
    fileURLToPath(new URL("../app/api/customers/route.ts", import.meta.url)),
    {
      "next/server": {
        NextResponse: {
          json: (body, init) => Response.json(body, init),
        },
      },
      "@/lib/require-right": {
        requireRight: async () =>
          accessStatus === "ok"
            ? { status: "ok", role, admin }
            : { status: accessStatus },
      },
    }
  );

  return { GET: route.GET, calls };
}

const listRecords = [
  {
    customer_id: "C-002",
    customer_name: "Acme Harbor",
    customer_address: "2 Bay St",
    terms: "Net 15",
    status: "Active",
  },
  {
    customer_id: "C-003",
    customer_name: "Harbor Supply",
    customer_address: "3 Bay St",
    terms: "COD",
    status: "Inactive",
  },
  {
    customer_id: "C-010",
    customer_name: "Zenith Co",
    customer_address: "10 Oak St",
    terms: "Net 30",
    status: "Active",
  },
];

test("customer status counts use the loaded records", () => {
  assert.deepEqual(customerList.getCustomerStatusCounts(listRecords), {
    active: 2,
    inactive: 1,
    all: 3,
  });
});

test("customer search supports customer number, name, address, and payment terms", () => {
  assert.deepEqual(
    customerList
      .filterCustomers(listRecords, "active", " c-010 ")
      .map((customer) => customer.customer_id),
    ["C-010"]
  );

  assert.deepEqual(
    customerList
      .filterCustomers(listRecords, "all", "ACME")
      .map((customer) => customer.customer_id),
    ["C-002"]
  );

  assert.deepEqual(
    customerList
      .filterCustomers(listRecords, "all", "oak st")
      .map((customer) => customer.customer_id),
    ["C-010"]
  );

  assert.deepEqual(
    customerList
      .filterCustomers(listRecords, "all", "net 15")
      .map((customer) => customer.customer_id),
    ["C-002"]
  );

  assert.deepEqual(
    customerList
      .filterCustomers(listRecords, "inactive", "cod")
      .map((customer) => customer.customer_id),
    ["C-003"]
  );

  assert.deepEqual(
    customerList
      .filterCustomers(listRecords, "all", "  ")
      .map((customer) => customer.customer_id),
    ["C-002", "C-003", "C-010"]
  );
});

test("customer API sorts Active, Inactive, and All records by customer number", async () => {
  const expected = {
    active: ["C-002", "C-010"],
    inactive: ["C-003"],
    all: ["C-002", "C-003", "C-010"],
  };

  for (const [status, customerNumbers] of Object.entries(expected)) {
    const { GET, calls } = createCustomerRoute();

    const response = await GET(
      new Request(`http://localhost/api/customers?status=${status}`)
    );

    const body = await response.json();

    assert.equal(response.status, 200);

    assert.deepEqual(
      body.customers.map((customer) => customer.customer_id),
      customerNumbers
    );

    assert.deepEqual(calls[0].orders, [
      ["custno", { ascending: true }],
    ]);

    assert.match(calls[0].columns, /stamp/);

    assert.equal(
      body.customers[0].stamp,
      status === "inactive" ? "2026-01-02" : "2026-01-03"
    );
  }
});

test("customer API search can be combined with a status filter", async () => {
  const { GET } = createCustomerRoute();

  const response = await GET(
    new Request(
      "http://localhost/api/customers?status=inactive&search=harbor"
    )
  );

  const body = await response.json();

  assert.equal(response.status, 200);

  assert.deepEqual(
    body.customers.map((customer) => customer.customer_id),
    ["C-003"]
  );
});

test("customer API searches address and payment terms", async () => {
  const addressRoute = createCustomerRoute();

  const addressResponse = await addressRoute.GET(
    new Request(
      "http://localhost/api/customers?status=all&search=Oak"
    )
  );

  const addressBody = await addressResponse.json();

  assert.equal(addressResponse.status, 200);

  assert.deepEqual(
    addressBody.customers.map((customer) => customer.customer_id),
    ["C-010"]
  );

  const termsRoute = createCustomerRoute();

  const termsResponse = await termsRoute.GET(
    new Request(
      "http://localhost/api/customers?status=all&search=Net%2015"
    )
  );

  const termsBody = await termsResponse.json();

  assert.equal(termsResponse.status, 200);

  assert.deepEqual(
    termsBody.customers.map((customer) => customer.customer_id),
    ["C-002"]
  );

  assert.deepEqual(
    addressRoute.calls.map((call) => call.searches[0]?.[0]),
    ["custno", "custname", "address", "payterms"]
  );
});

test("customer API keeps unauthenticated and unauthorized access blocked", async () => {
  const unauthenticated = createCustomerRoute({
    accessStatus: "unauthenticated",
  });

  const unauthenticatedResponse = await unauthenticated.GET(
    new Request("http://localhost/api/customers")
  );

  assert.equal(unauthenticatedResponse.status, 401);
  assert.equal(unauthenticated.calls.length, 0);

  const forbidden = createCustomerRoute({
    accessStatus: "forbidden",
  });

  const forbiddenResponse = await forbidden.GET(
    new Request("http://localhost/api/customers")
  );

  assert.equal(forbiddenResponse.status, 403);
  assert.equal(forbidden.calls.length, 0);

  const regularUser = createCustomerRoute({ role: "User" });

  const inactiveResponse = await regularUser.GET(
    new Request("http://localhost/api/customers?status=inactive")
  );

  assert.equal(inactiveResponse.status, 403);
  assert.equal(regularUser.calls.length, 0);

  const activeResponse = await regularUser.GET(
    new Request("http://localhost/api/customers?status=active")
  );

  const body = await activeResponse.json();

  assert.equal(activeResponse.status, 200);
  assert.equal(regularUser.calls.length, 1);

  assert.doesNotMatch(regularUser.calls[0].columns, /status|stamp/);

  assert.ok(
    body.customers.every(
      (customer) => !("status" in customer) && !("stamp" in customer)
    )
  );
});
