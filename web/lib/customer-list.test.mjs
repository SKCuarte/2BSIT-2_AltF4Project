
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
      payterm: "Net 30",
      status: "Active",
      stamp: "2026-01-01",
      is_deleted: false,
    },
    {
      custno: "C-003",
      custname: "Harbor Supply",
      address: "3 Bay St",
      payterm: "COD",
      status: "Inactive",
      stamp: "2026-01-02",
      is_deleted: false,
    },
    {
      custno: "C-002",
      custname: "Acme Harbor",
      address: "2 Bay St",
      payterm: "Net 15",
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

function createCustomerMutationRoute({
  accessStatus = "ok",
  allowedActions = ["ADD", "EDIT"],
  initialRows = [],
} = {}) {
  const rows = initialRows.map((row) => ({ ...row }));
  const calls = [];

  function selectedRow(call, row) {
    return Object.fromEntries(
      call.columns.split(",").map((column) => [column, row[column]])
    );
  }

  const admin = {
    from(table) {
      const call = {
        table,
        operation: "select",
        filters: [],
        columns: "",
        values: null,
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
        insert(values) {
          call.operation = "insert";
          call.values = values;
          return query;
        },
        update(values) {
          call.operation = "update";
          call.values = values;
          return query;
        },
        maybeSingle() {
          if (call.operation === "select") {
            const row = rows.find((candidate) =>
              call.filters.every(([column, value]) => candidate[column] === value)
            );
            return Promise.resolve({
              data: row ? selectedRow(call, row) : null,
              error: null,
            });
          }

          if (call.operation === "insert") {
            if (rows.some((row) => row.custno === call.values.custno)) {
              return Promise.resolve({
                data: null,
                error: { code: "23505" },
              });
            }
            const row = {
              ...call.values,
              status: "Active",
              is_deleted: false,
              stamp: "ADD test",
            };
            rows.push(row);
            return Promise.resolve({ data: selectedRow(call, row), error: null });
          }

          const row = rows.find((candidate) =>
            call.filters.every(([column, value]) => candidate[column] === value)
          );
          if (!row) return Promise.resolve({ data: null, error: null });
          Object.assign(row, call.values, { stamp: "EDIT test" });
          return Promise.resolve({ data: selectedRow(call, row), error: null });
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
        requireRight: async (_module, action) => {
          if (accessStatus !== "ok") return { status: accessStatus };
          if (action && !allowedActions.includes(action)) {
            return { status: "forbidden" };
          }
          return { status: "ok", role: "Admin", admin };
        },
      },
    }
  );

  return { POST: route.POST, PUT: route.PUT, calls, rows };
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
    ["custno", "custname", "address", "payterm"]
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

test("customer creation writes all required fields to the constrained payterm column", async () => {
  const route = createCustomerMutationRoute();
  const response = await route.POST(
    new Request("http://localhost/api/customers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customer_id: "C-011",
        customer_name: "New Customer",
        customer_address: "11 Main Street",
        terms: "Net 30",
      }),
    })
  );
  const body = await response.json();

  assert.equal(response.status, 201);
  assert.equal(body.customer.customer_id, "C-011");
  assert.equal(body.customer.terms, "Net 30");
  assert.deepEqual(route.calls[1].values, {
    custno: "C-011",
    custname: "New Customer",
    address: "11 Main Street",
    payterm: "Net 30",
  });
  assert.equal("payterms" in route.calls[1].values, false);
  assert.equal("status" in route.calls[1].values, false);
  assert.equal("is_deleted" in route.calls[1].values, false);
});

test("customer creation rejects duplicate numbers including deleted records", async () => {
  const route = createCustomerMutationRoute({
    initialRows: [{
      custno: "C-011",
      is_deleted: true,
      status: "Inactive",
    }],
  });
  const response = await route.POST(
    new Request("http://localhost/api/customers", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customer_id: "C-011",
        customer_name: "Existing customer",
        customer_address: "11 Main Street",
        terms: "30D",
      }),
    })
  );
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.fieldErrors.customer_id, "This customer number is already in use.");
  assert.equal(route.calls.length, 1);
});

test("customer mutations validate actual field lengths and constrained payment terms", async () => {
  const validCustomer = {
    customer_id: "C-013",
    customer_name: "Valid customer",
    customer_address: "13 Main Street",
    terms: "30D",
  };
  const invalidPayloads = [
    { ...validCustomer, customer_id: "C12345" },
    { ...validCustomer, customer_name: "n".repeat(101) },
    { ...validCustomer, customer_address: "a".repeat(201) },
    { ...validCustomer, terms: "Net 60" },
  ];

  for (const payload of invalidPayloads) {
    const route = createCustomerMutationRoute();
    const response = await route.POST(
      new Request("http://localhost/api/customers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      })
    );
    const body = await response.json();

    assert.equal(response.status, 400);
    assert.equal(typeof body.error, "string");
    assert.equal(route.calls.length, 0);
    if (payload.customer_id === "C12345") {
      assert.equal(
        body.fieldErrors.customer_id,
        "Customer number must be 5 characters or fewer."
      );
    }
  }
});

test("customer create and edit require a nonblank name, address, and payment term", async () => {
  const validCustomer = {
    customer_id: "C-012",
    customer_name: "Valid customer",
    customer_address: "12 Main Street",
    terms: "30D",
  };
  const invalidPayloads = [
    { customer_id: "C-012", customer_address: "12 Main Street", terms: "30D" },
    { ...validCustomer, customer_name: " " },
    { customer_id: "C-012", customer_name: "Valid customer", terms: "30D" },
    { ...validCustomer, customer_address: " " },
    { customer_id: "C-012", customer_name: "Valid customer", customer_address: "12 Main Street" },
    { ...validCustomer, terms: " " },
  ];

  for (const method of ["POST", "PUT"]) {
    for (const payload of invalidPayloads) {
      const route = createCustomerMutationRoute({
        initialRows: method === "PUT" ? [{
          custno: "C-012",
          custname: "Valid customer",
          address: "12 Main Street",
          payterm: "30D",
          status: "Active",
          is_deleted: false,
          stamp: "ADD test",
        }] : [],
      });
      const mutation = method === "POST" ? route.POST : route.PUT;
      const response = await mutation(
        new Request("http://localhost/api/customers", {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        })
      );
      const body = await response.json();

      assert.equal(response.status, 400);
      assert.ok(Object.keys(body.fieldErrors).length > 0);
      assert.equal(route.calls.length, 0);
    }
  }
});

test("customer create and edit reject caller-supplied status and deletion fields", async () => {
  const existingCustomer = {
    custno: "C-010",
    custname: "Customer",
    address: "Address",
    payterm: "30D",
    status: "Active",
    is_deleted: false,
    stamp: "ADD test",
  };

  for (const method of ["POST", "PUT"]) {
    const route = createCustomerMutationRoute({
      initialRows: method === "PUT" ? [existingCustomer] : [],
    });
    const mutation = method === "POST" ? route.POST : route.PUT;
    const response = await mutation(
      new Request("http://localhost/api/customers", {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customer_id: "C-010",
          customer_name: "Customer",
          customer_address: "Address",
          terms: "30D",
          status: "Inactive",
          is_deleted: true,
        }),
      })
    );

    assert.equal(response.status, 400);
    assert.equal(route.calls.length, 0);
    if (method === "PUT") {
      assert.deepEqual(route.rows[0], existingCustomer);
    }
  }
});

test("customer editing leaves the customer number and status fields unchanged", async () => {
  const route = createCustomerMutationRoute({
    initialRows: [{
      custno: "C123456789",
      custname: "Old Name",
      address: "Old address",
      payterm: "30D",
      status: "Active",
      is_deleted: false,
      stamp: "ADD test",
    }],
  });
  const response = await route.PUT(
    new Request("http://localhost/api/customers", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        customer_id: "C123456789",
        customer_name: "Updated Name",
        customer_address: "New address",
        terms: "Prepaid",
      }),
    })
  );
  const body = await response.json();
  const update = route.calls[0];

  assert.equal(response.status, 200);
  assert.equal(body.customer.customer_name, "Updated Name");
  assert.equal(body.customer.terms, "Prepaid");
  assert.deepEqual(update.values, {
    custname: "Updated Name",
    address: "New address",
    payterm: "Prepaid",
  });
  assert.deepEqual(update.filters, [
    ["custno", "C123456789"],
    ["is_deleted", false],
    ["status", "Active"],
  ]);
  assert.equal(route.rows[0].custno, "C123456789");
  assert.equal(route.rows[0].status, "Active");
  assert.equal(route.rows[0].is_deleted, false);
});

test("customer create and edit APIs reject requests without the matching right", async () => {
  for (const accessStatus of ["unauthenticated", "forbidden"]) {
    for (const [method, expectedStatus] of [
      ["POST", accessStatus === "unauthenticated" ? 401 : 403],
      ["PUT", accessStatus === "unauthenticated" ? 401 : 403],
    ]) {
      const route = createCustomerMutationRoute({ accessStatus });
      const response = await route[method](
        new Request("http://localhost/api/customers", {
          method,
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ customer_id: "C-014" }),
        })
      );

      assert.equal(response.status, expectedStatus);
      assert.equal(route.calls.length, 0);
    }
  }

  const missingEditRight = createCustomerMutationRoute({
    allowedActions: ["ADD"],
  });
  const editResponse = await missingEditRight.PUT(
    new Request("http://localhost/api/customers", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ customer_id: "C-010" }),
    })
  );
  assert.equal(editResponse.status, 403);
  assert.equal(missingEditRight.calls.length, 0);
});
