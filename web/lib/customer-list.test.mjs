
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ReactDOMServer = require("react-dom/server");

function loadTypeScript(filePath, imports, jsx = false) {
  const source = readFileSync(filePath, "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      ...(jsx ? { jsx: ts.JsxEmit.ReactJSX } : {}),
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

function renderCustomerListWithRights(role, rights) {
  const states = [
    [
      {
        customer_id: "C-010",
        customer_name: "Active Customer",
        customer_address: "10 Oak St",
        terms: "Net 30",
        status: "Active",
        stamp: "EDIT test",
        is_deleted: false,
      },
      {
        customer_id: "C-011",
        customer_name: "Inactive Customer",
        customer_address: "11 Oak St",
        terms: "COD",
        status: "Inactive",
        stamp: "DELETE test",
        is_deleted: true,
      },
    ],
    "all",
    false,
    "",
    "",
    null,
    {},
    "",
    "",
    false,
    "",
    null,
    0,
  ];
  let stateIndex = 0;
  const component = loadTypeScript(
    fileURLToPath(new URL("../components/customer-list.tsx", import.meta.url)),
    {
      react: {
        useEffect() {},
        useState() {
          return [states[stateIndex++], () => {}];
        },
      },
      "react/jsx-runtime": require("react/jsx-runtime"),
      "@/lib/customer-list": customerList,
    },
    true
  );
  const isAdministrator = role === "Admin" || role === "Superadmin";

  return ReactDOMServer.renderToStaticMarkup(
    component.CustomerList({
      role,
      canAddCustomer: rights.includes("ADD"),
      canEditCustomer: rights.includes("EDIT"),
      canDeleteCustomer: rights.includes("DELETE"),
      canRestoreCustomer: isAdministrator,
    })
  );
}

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
    {
      custno: "C-004",
      custname: "Inactive Customer",
      address: "4 Bay St",
      payterm: "COD",
      status: "Inactive",
      stamp: "2026-01-04",
      is_deleted: true,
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
  allowedActions = ["ADD", "EDIT", "DELETE"],
  role = "Admin",
  authUserId = "customer-actor-id",
  initialRows = [],
  databaseUpdateError = null,
  throwUpdateError = false,
} = {}) {
  const rows = initialRows.map((row) => ({ ...row }));
  const calls = [];

  function selectedRow(call, row) {
    return Object.fromEntries(
      call.columns.split(",").map((column) => [column, row[column]])
    );
  }

  const admin = {
    async rpc(name, args) {
      const call = { operation: "rpc", name, args };
      calls.push(call);
      if (throwUpdateError && ["DELETE", "RESTORE"].includes(args.p_action)) {
        throw new Error("database details must not reach the response");
      }
      if (
        databaseUpdateError &&
        ["DELETE", "RESTORE"].includes(args.p_action)
      ) {
        return { data: null, error: databaseUpdateError };
      }

      const row = rows.find((candidate) => candidate.custno === args.p_custno);
      if (args.p_action === "ADD") {
        if (row) return { data: null, error: { code: "23505" } };
        const inserted = {
          custno: args.p_custno,
          custname: args.p_custname,
          address: args.p_address,
          payterm: args.p_payterm,
          status: "Active",
          is_deleted: false,
          stamp: "ADD test",
        };
        rows.push(inserted);
        return { data: { ...inserted }, error: null };
      }
      if (!row) return { data: null, error: null };

      if (args.p_action === "EDIT") {
        if (row.is_deleted || row.status !== "Active") {
          return { data: null, error: null };
        }
        Object.assign(row, {
          custname: args.p_custname,
          address: args.p_address,
          payterm: args.p_payterm,
          stamp: "EDIT test",
        });
      } else if (args.p_action === "DELETE") {
        if (row.is_deleted) return { data: null, error: null };
        Object.assign(row, {
          is_deleted: true,
          status: "Inactive",
          stamp: "DELETE test",
        });
      } else {
        if (!row.is_deleted) return { data: null, error: null };
        Object.assign(row, {
          is_deleted: false,
          status: "Active",
          stamp: "RESTORE test",
        });
      }
      return { data: { ...row }, error: null };
    },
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

          if (throwUpdateError) {
            throw new Error("database details must not reach the response");
          }
          if (databaseUpdateError) {
            return Promise.resolve({ data: null, error: databaseUpdateError });
          }

          const row = rows.find((candidate) =>
            call.filters.every(([column, value]) => candidate[column] === value)
          );
          if (!row) return Promise.resolve({ data: null, error: null });
          const triggerFields = Object.hasOwn(call.values, "is_deleted")
            ? {
              status: call.values.is_deleted ? "Inactive" : "Active",
              stamp: call.values.is_deleted ? "DELETE test" : "RESTORE test",
            }
            : { stamp: "EDIT test" };
          Object.assign(row, call.values, triggerFields);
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
          return { status: "ok", role, admin, authUserId };
        },
      },
    }
  );
  const resourceRoute = loadTypeScript(
    fileURLToPath(
      new URL("../app/api/customers/[customerId]/route.ts", import.meta.url)
    ),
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
          return { status: "ok", role, admin, authUserId };
        },
      },
    }
  );

  return {
    POST: route.POST,
    PUT: route.PUT,
    DELETE: resourceRoute.DELETE,
    PATCH: resourceRoute.PATCH,
    calls,
    rows,
  };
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

test("customer deletion filtering is independent from customer status filtering", () => {
  const records = [
    { ...listRecords[0], is_deleted: false },
    { ...listRecords[1], is_deleted: true },
  ];

  assert.deepEqual(
    customerList
      .filterCustomers(records, "all", "", "active")
      .map((customer) => customer.customer_id),
    ["C-002"]
  );
  assert.deepEqual(
    customerList
      .filterCustomers(records, "all", "", "inactive")
      .map((customer) => customer.customer_id),
    ["C-003"]
  );
  assert.deepEqual(
    customerList
      .filterCustomers(records, "active", "", "inactive")
      .map((customer) => customer.customer_id),
    []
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

test("customer deletion filters are independent from customer status filters", async () => {
  const active = createCustomerRoute();
  const activeResponse = await active.GET(
    new Request("http://localhost/api/customers?status=all&deletion=active")
  );
  const activeBody = await activeResponse.json();

  assert.equal(activeResponse.status, 200);
  assert.deepEqual(
    activeBody.customers.map((customer) => customer.customer_id),
    ["C-002", "C-003", "C-010"]
  );
  assert.ok(activeBody.customers.every((customer) => customer.is_deleted === false));

  const inactive = createCustomerRoute();
  const inactiveResponse = await inactive.GET(
    new Request("http://localhost/api/customers?deletion=inactive")
  );
  const inactiveBody = await inactiveResponse.json();

  assert.equal(inactiveResponse.status, 200);
  assert.deepEqual(
    inactiveBody.customers.map((customer) => customer.customer_id),
    ["C-004"]
  );
  assert.equal(inactiveBody.customers[0].is_deleted, true);

  const all = createCustomerRoute();
  const allResponse = await all.GET(
    new Request("http://localhost/api/customers?status=all&deletion=all")
  );
  const allBody = await allResponse.json();

  assert.equal(allResponse.status, 200);
  assert.deepEqual(
    allBody.customers.map((customer) => customer.customer_id),
    ["C-002", "C-003", "C-004", "C-010"]
  );

  const combined = createCustomerRoute();
  const combinedResponse = await combined.GET(
    new Request("http://localhost/api/customers?status=inactive&deletion=inactive")
  );
  const combinedBody = await combinedResponse.json();

  assert.equal(combinedResponse.status, 200);
  assert.deepEqual(
    combinedBody.customers.map((customer) => customer.customer_id),
    ["C-004"]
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

  const inactiveDeletionResponse = await regularUser.GET(
    new Request("http://localhost/api/customers?deletion=inactive")
  );
  assert.equal(inactiveDeletionResponse.status, 403);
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

test("Admin and Superadmin can soft-delete customers with only is_deleted updated", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const route = createCustomerMutationRoute({
      role,
      initialRows: [{
        custno: "C-010",
        custname: "Customer",
        address: "Address",
        payterm: "30D",
        status: "Active",
        is_deleted: false,
        stamp: "ADD test",
      }],
    });
    const response = await route.DELETE(
      new Request("http://localhost/api/customers/C-010", { method: "DELETE" }),
      { params: Promise.resolve({ customerId: "C-010" }) }
    );
    const update = route.calls.find((call) => call.operation === "rpc");

    assert.equal(response.status, 200);
    assert.equal(update.name, "manage_customer");
    assert.equal(update.args.p_action, "DELETE");
    assert.equal(update.args.p_custno, "C-010");
    assert.equal(update.args.p_actor_auth_user_id, "customer-actor-id");
    assert.equal(route.rows[0].status, "Inactive");
    assert.equal(route.rows[0].stamp, "DELETE test");
    assert.equal(route.rows[0].is_deleted, true);
  }
});

test("Users need CUSTOMER/DELETE to soft-delete and cannot restore", async () => {
  const permittedUser = createCustomerMutationRoute({
    role: "User",
    allowedActions: ["DELETE"],
    initialRows: [{
      custno: "C-010",
      custname: "Customer",
      address: "Address",
      payterm: "30D",
      status: "Active",
      is_deleted: false,
      stamp: "ADD test",
    }],
  });
  const deleteResponse = await permittedUser.DELETE(
    new Request("http://localhost/api/customers/C-010", { method: "DELETE" }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  assert.equal(deleteResponse.status, 200);

  const deniedUser = createCustomerMutationRoute({
    role: "User",
    allowedActions: ["ADD"],
    initialRows: [{
      custno: "C-010",
      is_deleted: false,
    }],
  });
  const deniedDeleteResponse = await deniedUser.DELETE(
    new Request("http://localhost/api/customers/C-010", { method: "DELETE" }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  assert.equal(deniedDeleteResponse.status, 403);
  assert.equal(deniedUser.calls.length, 0);

  const restoreDespiteDeleteRight = createCustomerMutationRoute({
    role: "User",
    allowedActions: ["DELETE"],
    initialRows: [{
      custno: "C-010",
      is_deleted: true,
    }],
  });
  const restoreResponse = await restoreDespiteDeleteRight.PATCH(
    new Request("http://localhost/api/customers/C-010", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ is_deleted: false }),
    }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  assert.equal(restoreResponse.status, 403);
  assert.equal(restoreDespiteDeleteRight.calls.length, 0);
});

test("Admin and Superadmin can restore customers without changing trigger-managed fields", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const route = createCustomerMutationRoute({
      role,
      initialRows: [{
        custno: "C-010",
        custname: "Customer",
        address: "Address",
        payterm: "30D",
        status: "Inactive",
        is_deleted: true,
        stamp: "DELETE test",
      }],
    });
    const response = await route.PATCH(
      new Request("http://localhost/api/customers/C-010", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ is_deleted: false }),
      }),
      { params: Promise.resolve({ customerId: "C-010" }) }
    );
    const update = route.calls.find((call) => call.operation === "rpc");

    assert.equal(response.status, 200);
    assert.equal(update.name, "manage_customer");
    assert.equal(update.args.p_action, "RESTORE");
    assert.equal(update.args.p_actor_auth_user_id, "customer-actor-id");
    assert.equal(route.rows[0].status, "Active");
    assert.equal(route.rows[0].stamp, "RESTORE test");
    assert.equal(route.rows[0].is_deleted, false);
  }
});

test("restore PATCH can be called without a request body", async () => {
  const route = createCustomerMutationRoute({
    role: "Superadmin",
    initialRows: [{
      custno: "C-010",
      is_deleted: true,
      status: "Inactive",
      stamp: "DELETE test",
    }],
  });
  const response = await route.PATCH(
    new Request("http://localhost/api/customers/C-010", { method: "PATCH" }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );

  assert.equal(response.status, 200);
  assert.equal(route.calls[0].args.p_action, "RESTORE");
});

test("customer transitions reject missing, transitioned, and arbitrary requests", async () => {
  const missing = createCustomerMutationRoute();
  const missingResponse = await missing.DELETE(
    new Request("http://localhost/api/customers/C-099", { method: "DELETE" }),
    { params: Promise.resolve({ customerId: "C-099" }) }
  );
  assert.equal(missingResponse.status, 404);
  assert.equal(missing.calls.length, 1);

  const alreadyDeleted = createCustomerMutationRoute({
    initialRows: [{ custno: "C-010", is_deleted: true }],
  });
  const alreadyDeletedResponse = await alreadyDeleted.DELETE(
    new Request("http://localhost/api/customers/C-010", { method: "DELETE" }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  assert.equal(alreadyDeletedResponse.status, 404);

  const alreadyActive = createCustomerMutationRoute({
    initialRows: [{ custno: "C-010", is_deleted: false }],
  });
  const alreadyActiveResponse = await alreadyActive.PATCH(
    new Request("http://localhost/api/customers/C-010", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ is_deleted: false }),
    }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  assert.equal(alreadyActiveResponse.status, 404);

  const arbitraryRestore = createCustomerMutationRoute({
    initialRows: [{ custno: "C-010", is_deleted: true }],
  });
  const arbitraryRestoreResponse = await arbitraryRestore.PATCH(
    new Request("http://localhost/api/customers/C-010", {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ is_deleted: false, status: "Active" }),
    }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  assert.equal(arbitraryRestoreResponse.status, 400);
  assert.equal(arbitraryRestore.calls.length, 0);
});

test("customer delete failures return a neutral message without database details", async () => {
  const route = createCustomerMutationRoute({
    databaseUpdateError: {
      message: "private database details",
    },
    initialRows: [{ custno: "C-010", is_deleted: false }],
  });
  const response = await route.DELETE(
    new Request("http://localhost/api/customers/C-010", { method: "DELETE" }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.match(body.error, /Unable to deactivate this customer/);
  assert.doesNotMatch(body.error, /Active Sales/);
  assert.doesNotMatch(body.error, /private database details/);
  assert.equal(route.rows[0].is_deleted, false);
});

test("active Sales trigger blocks deactivation with a safe conflict response", async () => {
  const route = createCustomerMutationRoute({
    databaseUpdateError: {
      code: "P0001",
      message: "Cannot delete customer row: 3 active related record(s) still exist.",
    },
    initialRows: [{ custno: "C-010", is_deleted: false }],
  });
  const response = await route.DELETE(
    new Request("http://localhost/api/customers/C-010", { method: "DELETE" }),
    { params: Promise.resolve({ customerId: "C-010" }) }
  );
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.match(body.error, /active Sales records/);
  assert.doesNotMatch(body.error, /3 active related record/);
  assert.equal(route.rows[0].is_deleted, false);
});

test("Customer soft-delete migration blocks deactivation with active Sales", () => {
  const migration = readFileSync(
    new URL(
      "../../db/migrations/034_restore_customer_active_sales_guard.sql",
      import.meta.url
    ),
    "utf8"
  );
  const trigger = migration.match(
    /CREATE OR REPLACE FUNCTION public\.trg_check_children\(\)[\s\S]*?\$function\$;/
  );
  const customerCase = trigger?.[0].match(
    /WHEN 'customer' THEN([\s\S]*?)WHEN 'sales' THEN/
  );

  assert.ok(customerCase);
  assert.match(
    customerCase[1],
    /FROM public\.sales\s+WHERE custno = OLD\.custno AND NOT is_deleted/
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
  const createCall = route.calls.find((call) => call.operation === "rpc");
  assert.equal(createCall.name, "manage_customer");
  assert.deepEqual(createCall.args, {
    p_action: "ADD",
    p_custno: "C-011",
    p_custname: "New Customer",
    p_address: "11 Main Street",
    p_payterm: "Net 30",
    p_actor_auth_user_id: "customer-actor-id",
  });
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
  const update = route.calls.find((call) => call.operation === "rpc");

  assert.equal(response.status, 200);
  assert.equal(body.customer.customer_name, "Updated Name");
  assert.equal(body.customer.terms, "Prepaid");
  assert.equal(update.name, "manage_customer");
  assert.equal(update.args.p_action, "EDIT");
  assert.equal(update.args.p_custno, "C123456789");
  assert.equal(update.args.p_actor_auth_user_id, "customer-actor-id");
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

test("Customer APIs allow a User only the matching Add, Edit, or Delete right", async () => {
  const actions = [
    {
      right: "ADD",
      method: "POST",
      expectedStatus: 201,
      request: () => new Request("http://localhost/api/customers", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customer_id: "C-012",
          customer_name: "New Customer",
          customer_address: "12 Oak St",
          terms: "Net 30",
        }),
      }),
    },
    {
      right: "EDIT",
      method: "PUT",
      expectedStatus: 200,
      request: () => new Request("http://localhost/api/customers", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          customer_id: "C-010",
          customer_name: "Updated Customer",
          customer_address: "10 Oak St",
          terms: "Net 30",
        }),
      }),
    },
    {
      right: "DELETE",
      method: "DELETE",
      expectedStatus: 200,
      request: () => new Request("http://localhost/api/customers/C-010", {
        method: "DELETE",
      }),
      context: { params: Promise.resolve({ customerId: "C-010" }) },
    },
  ];

  for (const grant of [null, ...actions.map((action) => action.right)]) {
    for (const action of actions) {
      const route = createCustomerMutationRoute({
        role: "User",
        allowedActions: grant ? [grant] : [],
        initialRows: [{
          custno: "C-010",
          custname: "Active Customer",
          address: "10 Oak St",
          payterm: "Net 30",
          status: "Active",
          is_deleted: false,
          stamp: "ADD test",
        }],
      });
      const response = await route[action.method](
        action.request(),
        action.context
      );

      assert.equal(
        response.status,
        grant === action.right ? action.expectedStatus : 403,
        `${grant ?? "no right"} attempting Customer/${action.right}`
      );
      assert.equal(
        route.calls.length > 0,
        grant === action.right,
        `${grant ?? "no right"} database access for Customer/${action.right}`
      );
    }
  }
});

test("Customer action controls follow individual User rights and keep Restore admin-only", () => {
  const controls = [
    { right: "ADD", label: "Add Customer" },
    { right: "EDIT", label: 'aria-label="Edit Active Customer"' },
    { right: "DELETE", label: 'aria-label="Delete Active Customer"' },
  ];

  for (const grant of [null, ...controls.map((control) => control.right)]) {
    const html = renderCustomerListWithRights(
      "User",
      grant ? [grant] : []
    );
    for (const control of controls) {
      assert.equal(
        html.includes(control.label),
        grant === control.right,
        `${grant ?? "no right"} should ${grant === control.right ? "" : "not "}show ${control.label}`
      );
    }
    assert.doesNotMatch(html, /aria-label="Restore Inactive Customer"/);
  }

  for (const role of ["Admin", "Superadmin"]) {
    const html = renderCustomerListWithRights(
      role,
      controls.map((control) => control.right)
    );
    for (const control of controls) {
      assert.ok(html.includes(control.label), `${role} should show ${control.label}`);
    }
    assert.match(html, /aria-label="Restore Inactive Customer"/);
  }
});

test("actor-aware CRUD RPCs derive Stamp identity and enforce User action rights", () => {
  const migration = readFileSync(
    new URL(
      "../../db/migrations/040_stamp_identity_customer_product_employee_crud.sql",
      import.meta.url
    ),
    "utf8"
  );

  for (const functionName of [
    "manage_customer",
    "manage_product",
    "manage_employee",
  ]) {
    const definition = migration.match(
      new RegExp(
        `CREATE FUNCTION public\\.${functionName}\\([\\s\\S]*?\\$function\\$;`
      )
    )?.[0];
    assert.ok(definition, `${functionName} RPC must be defined`);
    assert.match(definition, /p_actor_auth_user_id UUID/);
    assert.match(definition, /actor\.auth_user_id::TEXT = p_actor_auth_user_id::TEXT/);
    assert.match(definition, /actor\.approval_status = 'Approved'/);
    assert.match(definition, /actor\.is_blocked = FALSE/);
    assert.match(definition, /set_config\('app\.username', actor_email, TRUE\)/);
    assert.match(definition, /actor_role = 'User' AND NOT EXISTS/);
    assert.match(definition, /FROM public\.user_permission AS assignment/);
    assert.match(
      migration,
      new RegExp(
        `REVOKE ALL PRIVILEGES ON FUNCTION public\\.${functionName}\\([\\s\\S]*?FROM PUBLIC, anon, authenticated, service_role;`
      )
    );
    assert.match(
      migration,
      new RegExp(
        `GRANT EXECUTE ON FUNCTION public\\.${functionName}\\([\\s\\S]*?TO service_role;`
      )
    );
  }

  const employeeDefinition = migration.match(
    /CREATE FUNCTION public\.manage_employee\([\s\S]*?\$function\$;/
  )?.[0];
  const employeeEdit = employeeDefinition?.match(
    /UPDATE public\.employee AS target\s+SET([\s\S]*?)\s+WHERE/
  )?.[1];
  assert.ok(employeeEdit);
  assert.doesNotMatch(employeeEdit, /\bempno\s*=/);
});

test("manage_customer accepts up to 10 Customer Number characters for every action", () => {
  const migration = readFileSync(
    new URL(
      "../../db/migrations/040_stamp_identity_customer_product_employee_crud.sql",
      import.meta.url
    ),
    "utf8"
  );
  const customerDefinition = migration.match(
    /CREATE FUNCTION public\.manage_customer\([\s\S]*?\$function\$;/
  )?.[0];
  const lengthLimit = customerDefinition?.match(
    /pg_catalog\.char_length\(p_custno\)\s*>\s*(\d+)/
  );

  assert.ok(customerDefinition);
  assert.ok(lengthLimit);
  assert.equal(Number(lengthLimit[1]), 10);
  assert.equal(10 > Number(lengthLimit[1]), false);
  assert.equal(11 > Number(lengthLimit[1]), true);
  assert.doesNotMatch(
    customerDefinition,
    /CASE\s+WHEN\s+p_action\s*=\s*'ADD'/
  );
});
