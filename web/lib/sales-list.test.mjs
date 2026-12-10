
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

const salesHelpers = loadTypeScript(
  fileURLToPath(new URL("./sales-list.ts", import.meta.url)),
  {}
);
const saleHeaderHelpers = loadTypeScript(
  fileURLToPath(new URL("./sales-header.ts", import.meta.url)),
  {}
);

function createQueryAdmin(dataByTable, rpcResult) {
  const calls = [];
  const rpcCalls = [];
  const admin = {
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      return rpcResult ?? { data: null, error: null };
    },
    from(table) {
      const call = { table, columns: "", filters: [], orders: [] };
      calls.push(call);
      const query = {
        select(columns) {
          call.columns = columns;
          return query;
        },
        in(column, values) {
          call.filters.push((row) => values.includes(row[column]));
          return query;
        },
        eq(column, value) {
          call.filters.push((row) => row[column] === value);
          return query;
        },
        lte(column, value) {
          call.filters.push((row) => row[column] <= value);
          return query;
        },
        order(column, options) {
          call.orders.push([column, options]);
          return query;
        },
        maybeSingle() {
          const rows = [...(dataByTable[table] ?? [])]
            .filter((row) => call.filters.every((filter) => filter(row)));
          return Promise.resolve({ data: rows[0] ?? null, error: null });
        },
        then(resolve, reject) {
          let rows = [...(dataByTable[table] ?? [])]
            .filter((row) => call.filters.every((filter) => filter(row)));
          for (const [column, options] of call.orders) {
            rows.sort((left, right) => {
              const comparison = String(left[column]).localeCompare(String(right[column]));
              return options?.ascending === false ? -comparison : comparison;
            });
          }
          const data = rows.map((row) =>
            Object.fromEntries(
              call.columns.split(",").map((column) => [column, row[column]])
            )
          );
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
  };
  return { admin, calls, rpcCalls };
}

function loadSalesRoute({
  role = "User",
  status = "ok",
  allowedActions = ["ADD_SALE"],
  authUserId = "00000000-0000-4000-8000-000000000001",
  dataByTable = {},
  rpcResult,
} = {}) {
  const { admin, calls, rpcCalls } = createQueryAdmin(dataByTable, rpcResult);
  const imports = {
    "next/server": {
      NextResponse: { json: (body, init) => Response.json(body, init) },
    },
    "@/lib/require-right": {
      requireRight: async (_module, action) =>
        status !== "ok"
          ? { status }
          : action && !allowedActions.includes(action)
            ? { status: "forbidden" }
            : { status: "ok", role, admin, authUserId },
    },
    "@/lib/sales-list": salesHelpers,
    "@/lib/sales-header": saleHeaderHelpers,
  };
  const route = loadTypeScript(
    fileURLToPath(new URL("../app/api/sales/route.ts", import.meta.url)),
    imports
  );
  return { GET: route.GET, POST: route.POST, calls, rpcCalls };
}

function loadSaleHeaderRecordRoute({
  role = "User",
  status = "ok",
  allowedActions = ["EDIT_SALE", "DELETE_SALE"],
  rpcResult = { data: true, error: null },
  dataByTable = {},
} = {}) {
  const { admin, calls, rpcCalls } = createQueryAdmin(dataByTable, rpcResult);
  const imports = {
    "next/server": {
      NextResponse: { json: (body, init) => Response.json(body, init) },
    },
    "@/lib/require-right": {
      requireRight: async (_module, action) =>
        status !== "ok"
          ? { status }
          : action && !allowedActions.includes(action)
            ? { status: "forbidden" }
            : {
                status: "ok",
                role,
                admin,
                authUserId: "00000000-0000-4000-8000-000000000001",
              },
    },
    "@/lib/sales-header": saleHeaderHelpers,
    "@/lib/sales-header-api": loadTypeScript(
      fileURLToPath(new URL("./sales-header-api.ts", import.meta.url)),
      {
        "next/server": {
          NextResponse: { json: (body, init) => Response.json(body, init) },
        },
      }
    ),
  };
  const route = loadTypeScript(
    fileURLToPath(new URL("../app/api/sales/[transno]/route.ts", import.meta.url)),
    imports
  );
  return { ...route, calls, rpcCalls };
}

function loadSalesOptionsRoute({
  role = "User",
  status = "ok",
  allowedActions = ["ADD_SALE"],
  dataByTable = {},
} = {}) {
  const { admin, calls } = createQueryAdmin(dataByTable);
  const route = loadTypeScript(
    fileURLToPath(new URL("../app/api/sales/options/route.ts", import.meta.url)),
    {
      "next/server": {
        NextResponse: { json: (body, init) => Response.json(body, init) },
      },
      "@/lib/require-right": {
        requireRight: async (_module, action) =>
          status !== "ok"
            ? { status }
            : action && !allowedActions.includes(action)
              ? { status: "forbidden" }
              : { status: "ok", role, admin },
      },
    }
  );
  return { GET: route.GET, calls };
}

const salesFixtures = {
  sales_active: [
    {
      transno: "TR000001",
      salesdate: "2025-03-01",
      custno: "C-010",
      empno: "E-002",
      is_deleted: false,
      stamp: "ADD operator",
    },
  ],
  customer_active: [{ custno: "C-010", custname: "Zenith Co" }],
  employee_active: [{ empno: "E-002", firstname: "Sam", lastname: "Lee" }],
  salesdetail_active: [
    { transno: "TR000001", prodcode: "P-001", quantity: "2.00" },
  ],
  pricehist_active: [
    { prodcode: "P-001", effdate: "2025-02-01", unitprice: "10.00" },
    { prodcode: "P-001", effdate: "2025-03-02", unitprice: "99.00" },
  ],
};

test("Sales list columns and search use the required header fields", () => {
  assert.deepEqual(
    salesHelpers.SALES_LIST_COLUMNS.map((column) => column.label),
    ["Trans No", "Sales Date", "Customer", "Employee", "Total", "Actions"]
  );
  assert.deepEqual(
    salesHelpers.getSalesListColumns("User").map((column) => column.label),
    ["Trans No", "Sales Date", "Customer", "Employee", "Total", "Actions"]
  );
  for (const role of ["Admin", "Superadmin"]) {
    assert.deepEqual(
      salesHelpers.getSalesListColumns(role).map((column) => column.label),
      ["Trans No", "Sales Date", "Customer", "Employee", "Total", "Stamp", "Actions"]
    );
  }

  const sale = {
    trans_no: "TR000001",
    sales_date: "2025-03-01",
    customer_id: "C-010",
    customer_name: "Zenith Co",
    employee_id: "E-002",
    employee_name: "Sam Lee",
    total: "20.00",
    status: "Active",
  };
  assert.deepEqual(salesHelpers.filterSales([sale], "zenith"), [sale]);
  assert.deepEqual(salesHelpers.filterSales([sale], "TR000001"), [sale]);
  assert.deepEqual(salesHelpers.filterSales([sale], "no match"), []);

  const inactiveSale = { ...sale, trans_no: "TR000002", status: "Inactive" };
  const sales = [sale, inactiveSale];
  assert.deepEqual(salesHelpers.getSalesStatusCounts(sales), {
    active: 1,
    inactive: 1,
    all: 2,
  });
  assert.deepEqual(salesHelpers.filterSalesByStatus(sales, "active"), [sale]);
  assert.deepEqual(salesHelpers.filterSalesByStatus(sales, "inactive"), [inactiveSale]);
  assert.deepEqual(salesHelpers.filterSalesByStatus(sales, "all"), sales);
});

test("Sales list API omits Status and Stamp from ordinary User responses", async () => {
  const route = loadSalesRoute({
    dataByTable: {
      ...salesFixtures,
      sales_active: [{
        ...salesFixtures.sales_active[0],
        stamp: "ADD private audit stamp",
      }],
    },
  });
  const response = await route.GET();
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(Object.hasOwn(result.sales[0], "status"), false);
  assert.equal(Object.hasOwn(result.sales[0], "stamp"), false);
  assert.equal(
    route.calls.find((call) => call.table === "sales_active").columns.includes("stamp"),
    false
  );
});

test("Sales API returns permitted headers with totals from applicable historical prices", async () => {
  const route = loadSalesRoute({ dataByTable: salesFixtures });
  const response = await route.GET();
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(result.sales, [{
    trans_no: "TR000001",
    sales_date: "2025-03-01",
    customer_id: "C-010",
    customer_name: "Zenith Co",
    employee_id: "E-002",
    employee_name: "Sam Lee",
    total: "20.00",
  }]);
  assert.equal(Object.hasOwn(result.sales[0], "stamp"), false);
  assert.ok(route.calls.some((call) => call.table === "sales_active"));
  assert.ok(route.calls.some((call) => call.table === "salesdetail_active"));
  const priceCall = route.calls.find((call) => call.table === "pricehist_active");
  assert.ok(priceCall);
  assert.ok(priceCall.filters.some((filter) =>
    filter({ prodcode: "P-001", effdate: "2025-03-01" })
  ));
  assert.ok(route.calls.some((call) => call.table === "customer_active"));
  assert.ok(route.calls.some((call) => call.table === "employee_active"));
});

test("Sales API denies users without module access before querying history", async () => {
  const route = loadSalesRoute({ status: "forbidden" });
  const response = await route.GET();

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: "You do not have access to sales records.",
  });
  assert.deepEqual(route.calls, []);
});

test("Sales API validates required header fields before calling the database", async () => {
  const route = loadSalesRoute();

  const response = await route.POST(new Request("http://localhost/api/sales", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sales_date: "2026-12-09",
      customer_id: "C-002",
    }),
  }));

  const result = await response.json();

  assert.equal(response.status, 400);
  assert.equal(
    result.fieldErrors.employee_id,
    "Select a valid employee number."
  );
  assert.deepEqual(route.rpcCalls, []);
});

test("Sales API creates an audited header with the existing Add Sale right", async () => {
  const route = loadSalesRoute({
    rpcResult: {
      data: {
        transno: "TR000125",
        salesdate: "2026-12-09",
        custno: "C-002",
        empno: "E-003",
        is_deleted: false,
        stamp: "ADD tester",
      },
      error: null,
    },
  });

  const response = await route.POST(new Request("http://localhost/api/sales", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sales_date: "2026-12-09",
      customer_id: "C-002",
      employee_id: "E-003",
    }),
  }));

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    sale: {
      trans_no: "TR000125",
      sales_date: "2026-12-09",
      customer_id: "C-002",
      employee_id: "E-003",
    },
  });

  assert.deepEqual(route.rpcCalls, [{
    name: "create_sales_header",
    args: {
      p_salesdate: "2026-12-09",
      p_custno: "C-002",
      p_empno: "E-003",
      p_actor_auth_user_id: "00000000-0000-4000-8000-000000000001",
    },
  }]);
});

test("Sales API rejects manual creation without Add Sale permission", async () => {
  const route = loadSalesRoute({ allowedActions: [] });
  const response = await route.POST(new Request("http://localhost/api/sales", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sales_date: "2026-12-09",
      customer_id: "C-002",
      employee_id: "E-003",
    }),
  }));

  assert.equal(response.status, 403);
  assert.deepEqual(route.rpcCalls, []);
});

test("Sales header Edit and Delete require their matching rights and use the audited RPC", async () => {
  const input = {
    sales_date: "2026-12-09",
    customer_id: "C-002",
    employee_id: "E-003",
  };
  const editRoute = loadSaleHeaderRecordRoute();
  const editResponse = await editRoute.PUT(
    new Request("http://localhost/api/sales/TR000125", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(editResponse.status, 200);
  assert.deepEqual(await editResponse.json(), { success: true });
  assert.deepEqual(editRoute.rpcCalls, [{
    name: "manage_sales_header",
    args: {
      p_action: "EDIT",
      p_transno: "TR000125",
      p_salesdate: input.sales_date,
      p_custno: input.customer_id,
      p_empno: input.employee_id,
      p_actor_auth_user_id: "00000000-0000-4000-8000-000000000001",
    },
  }]);

  const deleteRoute = loadSaleHeaderRecordRoute();
  const deleteResponse = await deleteRoute.DELETE(
    new Request("http://localhost/api/sales/TR000125", { method: "DELETE" }),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(deleteResponse.status, 200);
  assert.deepEqual(await deleteResponse.json(), { success: true });
  assert.deepEqual(deleteRoute.rpcCalls[0], {
    name: "manage_sales_header",
    args: {
      p_action: "DELETE",
      p_transno: "TR000125",
      p_salesdate: null,
      p_custno: null,
      p_empno: null,
      p_actor_auth_user_id: "00000000-0000-4000-8000-000000000001",
    },
  });

  const denied = loadSaleHeaderRecordRoute({ allowedActions: [] });
  const deniedResponse = await denied.PUT(
    new Request("http://localhost/api/sales/TR000125", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(deniedResponse.status, 403);
  assert.deepEqual(denied.rpcCalls, []);

  const deniedDelete = loadSaleHeaderRecordRoute({
    allowedActions: ["EDIT_SALE"],
  });
  const deniedDeleteResponse = await deniedDelete.DELETE(
    new Request("http://localhost/api/sales/TR000125", { method: "DELETE" }),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(deniedDeleteResponse.status, 403);
  assert.deepEqual(deniedDelete.rpcCalls, []);
});

test("Sales header restore uses the existing Delete right and is Admin/Superadmin-only", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const route = loadSaleHeaderRecordRoute({ role });
    const response = await route.PATCH(
      new Request("http://localhost/api/sales/TR000125", { method: "PATCH" }),
      { params: Promise.resolve({ transno: "TR000125" }) }
    );

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true });
    assert.deepEqual(route.rpcCalls, [{
      name: "restore_sales_header",
      args: {
        p_transno: "TR000125",
        p_actor_auth_user_id: "00000000-0000-4000-8000-000000000001",
      },
    }]);
  }

  const userRoute = loadSaleHeaderRecordRoute({ role: "User" });
  const userResponse = await userRoute.PATCH(
    new Request("http://localhost/api/sales/TR000125", { method: "PATCH" }),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(userResponse.status, 403);
  assert.deepEqual(userRoute.rpcCalls, []);

  const deniedAdminRoute = loadSaleHeaderRecordRoute({
    role: "Admin",
    allowedActions: [],
  });
  const deniedAdminResponse = await deniedAdminRoute.PATCH(
    new Request("http://localhost/api/sales/TR000125", { method: "PATCH" }),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(deniedAdminResponse.status, 403);
  assert.deepEqual(deniedAdminRoute.rpcCalls, []);
});

test("Edit Sale GET returns only the permitted header fields", async () => {
  const activeHeader = {
    transno: "TR000125",
    salesdate: "2026-12-09",
    custno: "C-002",
    empno: "E-003",
    is_deleted: false,
    stamp: "must not be selected",
  };
  const route = loadSaleHeaderRecordRoute({
    allowedActions: ["EDIT_SALE"],
    dataByTable: { sales_active: [activeHeader] },
  });
  const response = await route.GET(
    new Request("http://localhost/api/sales/TR000125"),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    sale: {
      trans_no: "TR000125",
      sales_date: "2026-12-09",
      customer_id: "C-002",
      employee_id: "E-003",
      status: "Active",
    },
  });
  assert.deepEqual(route.calls.map(({ table, columns }) => ({ table, columns })), [{
    table: "sales_active",
    columns: "transno,salesdate,custno,empno,is_deleted",
  }]);

  const denied = loadSaleHeaderRecordRoute({ allowedActions: [] });
  const deniedResponse = await denied.GET(
    new Request("http://localhost/api/sales/TR000125"),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(deniedResponse.status, 403);
  assert.deepEqual(denied.calls, []);
});

test("Sales API handles generated transaction number conflicts safely", async () => {
  const route = loadSalesRoute({
    rpcResult: { data: null, error: { code: "23505" } },
  });

  const response = await route.POST(new Request("http://localhost/api/sales", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sales_date: "2026-12-09",
      customer_id: "C-002",
      employee_id: "E-003",
    }),
  }));

  const result = await response.json();

  assert.equal(response.status, 503);
  assert.equal(
    result.error,
    "Unable to generate a unique transaction number. Please try again."
  );
  assert.deepEqual(route.rpcCalls, [{
    name: "create_sales_header",
    args: {
      p_salesdate: "2026-12-09",
      p_custno: "C-002",
      p_empno: "E-003",
      p_actor_auth_user_id: "00000000-0000-4000-8000-000000000001",
    },
  }]);
});

test("Admin and Superadmin receive status and Stamp for active and inactive sales", async () => {
  const inactiveSale = {
    transno: "TR000002",
    salesdate: null,
    custno: null,
    empno: null,
    is_deleted: true,
    stamp: "DELETE operator",
  };
  const dataByTable = {
    ...salesFixtures,
    sales: [...salesFixtures.sales_active, inactiveSale],
    customer: salesFixtures.customer_active,
    employee: salesFixtures.employee_active,
  };

  for (const role of ["Admin", "Superadmin"]) {
    const route = loadSalesRoute({ role, dataByTable });
    const response = await route.GET();
    const result = await response.json();

    assert.equal(response.status, 200);
    assert.equal(result.sales.length, 2);
    assert.equal(result.sales[1].status, "Inactive");
    assert.equal(result.sales[0].stamp, "ADD operator");
    assert.equal(result.sales[1].stamp, "DELETE operator");
    assert.ok(route.calls.some((call) => call.table === "sales"));
    assert.ok(route.calls.some((call) =>
      call.table === "sales" && call.columns.split(",").includes("stamp")
    ));
    assert.ok(!route.calls.some((call) => call.table === "sales_active"));
  }
});

test("Sales creation and update reject client-supplied Stamp", async () => {
  const createRoute = loadSalesRoute();
  const createResponse = await createRoute.POST(
    new Request("http://localhost/api/sales", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sales_date: "2026-12-09",
        customer_id: "C-002",
        employee_id: "E-003",
        stamp: "ADD forged",
      }),
    })
  );
  assert.equal(createResponse.status, 400);
  assert.deepEqual(createRoute.rpcCalls, []);

  const updateRoute = loadSaleHeaderRecordRoute();
  const updateResponse = await updateRoute.PUT(
    new Request("http://localhost/api/sales/TR000125", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sales_date: "2026-12-09",
        customer_id: "C-002",
        employee_id: "E-003",
        stamp: "EDIT forged",
      }),
    }),
    { params: Promise.resolve({ transno: "TR000125" }) }
  );
  assert.equal(updateResponse.status, 400);
  assert.deepEqual(updateRoute.rpcCalls, []);
});

test("sale options use active Customer and Employee records", async () => {
  const route = loadSalesOptionsRoute({
    dataByTable: {
      customer_active: [{ custno: "C-010", custname: "Zenith Co" }],
      employee_active: [{ empno: "E-002", firstname: "Sam", lastname: "Lee" }],
    },
  });
  const response = await route.GET();

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    customers: [{ customer_id: "C-010", customer_name: "Zenith Co" }],
    employees: [{ employee_id: "E-002", employee_name: "Sam Lee" }],
  });
  assert.deepEqual(route.calls.map((call) => call.table).sort(), [
    "customer_active",
    "employee_active",
  ]);
});

test("sale options require Add Sale permission before querying records", async () => {
  const route = loadSalesOptionsRoute({
    allowedActions: [],
    dataByTable: {
      customer_active: [{ custno: "C-010", custname: "Zenith Co" }],
      employee_active: [{ empno: "E-002", firstname: "Sam", lastname: "Lee" }],
    },
  });
  const response = await route.GET();

  assert.equal(response.status, 403);
  assert.deepEqual(await response.json(), {
    error: "You do not have access to sales records.",
  });
  assert.deepEqual(route.calls, []);
});

test("Edit Sale permission also permits loading Customer and Employee options", async () => {
  const route = loadSalesOptionsRoute({
    allowedActions: ["EDIT_SALE"],
    dataByTable: {
      customer_active: [{ custno: "C-010", custname: "Zenith Co" }],
      employee_active: [{ empno: "E-002", firstname: "Sam", lastname: "Lee" }],
    },
  });
  const response = await route.GET();

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    customers: [{ customer_id: "C-010", customer_name: "Zenith Co" }],
    employees: [{ employee_id: "E-002", employee_name: "Sam Lee" }],
  });
});

test("New Sale and Edit navigate to separate pages while Sales filters remain", async () => {
  const states = [
    [
      {
        trans_no: "TR000001",
        sales_date: "2025-03-01",
        customer_id: "C-010",
        customer_name: "Zenith Co",
        employee_id: "E-002",
        employee_name: "Sam Lee",
        total: "20.00",
        status: "Active",
        stamp: "ADD operator",
      },
      {
        trans_no: "TR000002",
        sales_date: "2025-03-02",
        customer_id: "C-010",
        customer_name: "Zenith Co",
        employee_id: "E-002",
        employee_name: "Sam Lee",
        total: null,
        status: "Inactive",
        stamp: "DELETE operator",
      },
    ],
    false,
    "",
    "",
    "active",
    0,
    false,
    "",
  ];
  const navigations = [];
  let stateIndex = 0;
  const component = loadTypeScript(
    fileURLToPath(new URL("../components/sales-list.tsx", import.meta.url)),
    {
      react: {
        useEffect() {},
        useState(initialValue) {
          const index = stateIndex++;
          if (states[index] === undefined) states[index] = initialValue;
          return [states[index], (value) => {
            states[index] = typeof value === "function" ? value(states[index]) : value;
          }];
        },
      },
      "react/jsx-runtime": require("react/jsx-runtime"),
      "next/navigation": {
        useRouter: () => ({ push: (href) => navigations.push(href) }),
      },
      "@/lib/sales-list": salesHelpers,
      "@/components/sales-details": { SalesDetails: () => null },
      "@/lib/product-list": {
        formatProductPrice: (price) => price ?? "â€”",
      },
    },
    true
  );
  const render = () => {
    stateIndex = 0;
    return component.SalesList({
      role: "Admin",
      canAddSale: true,
      canEditSale: true,
      canDeleteSale: true,
      canViewSaleDetail: true,
      canAddSaleDetail: false,
      canEditSaleDetail: false,
      canDeleteSaleDetail: false,
      canRestoreSale: true,
      canRestoreSaleDetail: true,
    });
  };
  const findElement = (node, predicate) => {
    if (!node || typeof node !== "object") return null;
    if (predicate(node)) return node;
    const children = node.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
      const found = findElement(child, predicate);
      if (found) return found;
    }
    return null;
  };
  const textContent = (node) => {
    if (typeof node === "string" || typeof node === "number") return String(node);
    if (!node || typeof node !== "object") return "";
    const children = node.props?.children;
    return (Array.isArray(children) ? children : [children])
      .map(textContent)
      .join("");
  };

  let tree = render();
  const newSaleButton = findElement(
    tree,
    (node) => node.type === "button" && node.props.children?.[1] === "New Sale"
  );
  assert.ok(newSaleButton);
  newSaleButton.props.onClick();
  assert.deepEqual(navigations, ["/dashboard/sales/new"]);
  const editButton = findElement(
    tree,
    (node) => node.type === "button" && textContent(node).trim() === "Edit"
  );
  assert.ok(editButton);
  editButton.props.onClick();
  assert.deepEqual(navigations, [
    "/dashboard/sales/new",
    "/dashboard/sales/TR000001/edit",
  ]);
  let html = ReactDOMServer.renderToStaticMarkup(tree);
  assert.doesNotMatch(html, /Transaction No\.|Employee \(Salesperson\)/);
  assert.match(html, /Active \(1\)/);
  assert.match(html, /Inactive \(1\)/);
  assert.match(html, /All \(2\)/);

  const inactiveFilter = findElement(
    tree,
    (node) => node.type === "button" && textContent(node).trim() === "Inactive (1)"
  );
  assert.ok(inactiveFilter);
  inactiveFilter.props.onClick();
  tree = render();
  html = ReactDOMServer.renderToStaticMarkup(tree);
  assert.match(html, /TR000002/);
  assert.doesNotMatch(html, /TR000001/);

  const allFilter = findElement(
    tree,
    (node) => node.type === "button" && textContent(node).trim() === "All (2)"
  );
  assert.ok(allFilter);
  allFilter.props.onClick();
  tree = render();
  html = ReactDOMServer.renderToStaticMarkup(tree);
  assert.match(html, /TR000001/);
  assert.match(html, /TR000002/);

  const salesWithInactive = states[0];
  states[0] = [states[0][0]];
  states[4] = "active";
  stateIndex = 0;
  tree = component.SalesList({
    role: "User",
    canAddSale: false,
    canEditSale: true,
    canDeleteSale: true,
    canViewSaleDetail: true,
    canAddSaleDetail: false,
    canEditSaleDetail: false,
    canDeleteSaleDetail: false,
    canRestoreSale: false,
    canRestoreSaleDetail: false,
  });
  html = ReactDOMServer.renderToStaticMarkup(tree);
  assert.doesNotMatch(html, /Filter sales by status/);
  assert.match(html, /TR000001/);
  assert.doesNotMatch(html, /TR000002/);
  assert.match(html, /aria-label="Search sales"/);
  assert.doesNotMatch(html, /New Sale|Active \(1\)|Inactive \(1\)|All \(1\)/);
  assert.doesNotMatch(html, /Stamp|<th[^>]*>Status<\/th>/);

  const actionLabels = ["Details", "Edit", "Delete"].map((label) =>
    findElement(
      tree,
      (node) => node.type === "button" && textContent(node).trim() === label
    )
  );
  assert.ok(actionLabels.every(Boolean));
  assert.ok(actionLabels[0].props.className.includes("um-action"));
  assert.ok(actionLabels[1].props.className.includes("um-action"));
  assert.ok(!actionLabels[0].props.className.includes("um-action-block"));
  assert.ok(!actionLabels[1].props.className.includes("um-action-block"));
  assert.ok(actionLabels[2].props.className.includes("um-action-block"));
  assert.doesNotMatch(html, /Confirm Delete|Delete TR000001\?/);

  const savedWindow = globalThis.window;
  const savedFetch = globalThis.fetch;
  const confirmations = [];
  const deleteRequests = [];
  try {
    globalThis.window = {
      confirm(message) {
        confirmations.push(message);
        return false;
      },
    };
    globalThis.fetch = async (...args) => {
      deleteRequests.push(args);
      return { ok: true, json: async () => ({ success: true }) };
    };
    actionLabels[2].props.onClick();
    assert.deepEqual(confirmations, [
      "Mark this sale as inactive? Its line items will remain in history.",
    ]);
    assert.deepEqual(deleteRequests, []);
  } finally {
    if (savedWindow === undefined) delete globalThis.window;
    else globalThis.window = savedWindow;
    globalThis.fetch = savedFetch;
  }

  for (const role of ["Admin", "Superadmin"]) {
    states[0] = salesWithInactive;
    stateIndex = 0;
    tree = component.SalesList({
      role,
      canAddSale: false,
      canEditSale: true,
      canDeleteSale: true,
      canViewSaleDetail: true,
      canAddSaleDetail: false,
      canEditSaleDetail: false,
      canDeleteSaleDetail: false,
      canRestoreSale: true,
      canRestoreSaleDetail: true,
    });
    html = ReactDOMServer.renderToStaticMarkup(tree);
    assert.match(html, /Filter sales by status/);
    assert.match(html, /Active \(1\)/);
    assert.match(html, /Inactive \(1\)/);
    assert.match(html, /All \(2\)/);
    assert.match(html, /<th[^>]*>Stamp<\/th>/);
    assert.match(html, /ADD operator/);
    assert.doesNotMatch(html, /<th[^>]*>Status<\/th>/);
  }

  states[0] = salesWithInactive;
  states[4] = "inactive";
  stateIndex = 0;
  tree = component.SalesList({
    role: "Admin",
    canAddSale: false,
    canEditSale: true,
    canDeleteSale: true,
    canViewSaleDetail: true,
    canAddSaleDetail: false,
    canEditSaleDetail: false,
    canDeleteSaleDetail: false,
    canRestoreSale: true,
    canRestoreSaleDetail: false,
  });
  html = ReactDOMServer.renderToStaticMarkup(tree);
  assert.match(html, /TR000002/);
  assert.doesNotMatch(html, /TR000001/);
  assert.match(html, />Restore</);
  assert.doesNotMatch(html, />\s*(?:View|Details|Edit|Delete)\s*</);

  const activeSale = salesWithInactive.find((sale) => sale.trans_no === "TR000001");
  assert.ok(activeSale);
  const savedWindowAfterRestoreTest = globalThis.window;
  const savedFetchAfterRestoreTest = globalThis.fetch;
  const confirmationsAfterRestoreTest = [];
  const deleteRequestsAfterRestoreTest = [];
  try {
    globalThis.window = {
      confirm(message) {
        confirmationsAfterRestoreTest.push(message);
        return true;
      },
    };
    globalThis.fetch = async (...args) => {
      deleteRequestsAfterRestoreTest.push(args);
      activeSale.status = args[1].method === "DELETE" ? "Inactive" : "Active";
      return { ok: true, json: async () => ({ success: true }) };
    };

    states[0] = salesWithInactive;
    states[4] = "active";
    stateIndex = 0;
    tree = component.SalesList({
      role: "Admin",
      canAddSale: false,
      canEditSale: true,
      canDeleteSale: true,
      canViewSaleDetail: true,
      canAddSaleDetail: false,
      canEditSaleDetail: false,
      canDeleteSaleDetail: false,
      canRestoreSale: true,
      canRestoreSaleDetail: false,
    });
    const activeDelete = findElement(
      tree,
      (node) => node.type === "button" &&
        node.props["aria-label"] === "Delete TR000001"
    );
    assert.ok(activeDelete);
    activeDelete.props.onClick();
    await new Promise((resolve) => setTimeout(resolve, 0));

    stateIndex = 0;
    tree = component.SalesList({
      role: "Admin",
      canAddSale: false,
      canEditSale: true,
      canDeleteSale: true,
      canViewSaleDetail: true,
      canAddSaleDetail: false,
      canEditSaleDetail: false,
      canDeleteSaleDetail: false,
      canRestoreSale: true,
      canRestoreSaleDetail: false,
    });
    html = ReactDOMServer.renderToStaticMarkup(tree);
    assert.deepEqual(confirmationsAfterRestoreTest, [
      "Mark this sale as inactive? Its line items will remain in history.",
    ]);
    assert.equal(deleteRequestsAfterRestoreTest[0][1].method, "DELETE");
    assert.match(html, /Inactive \(2\)/);
    assert.match(html, /aria-pressed="true"[^>]*>Inactive \(2\)/);
    assert.match(html, /Restore/);
    assert.doesNotMatch(html, />\s*(?:View|Details|Edit|Delete)\s*</);

    stateIndex = 0;
    tree = component.SalesList({
      role: "Admin",
      canAddSale: false,
      canEditSale: true,
      canDeleteSale: true,
      canViewSaleDetail: true,
      canAddSaleDetail: false,
      canEditSaleDetail: false,
      canDeleteSaleDetail: false,
      canRestoreSale: true,
      canRestoreSaleDetail: false,
    });
    const restoreButton = findElement(
      tree,
      (node) => node.type === "button" &&
        node.props["aria-label"] === "Restore TR000001"
    );
    assert.ok(restoreButton);
    restoreButton.props.onClick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    stateIndex = 0;
    tree = component.SalesList({
      role: "Admin",
      canAddSale: false,
      canEditSale: true,
      canDeleteSale: true,
      canViewSaleDetail: true,
      canAddSaleDetail: false,
      canEditSaleDetail: false,
      canDeleteSaleDetail: false,
      canRestoreSale: true,
      canRestoreSaleDetail: false,
    });
    html = ReactDOMServer.renderToStaticMarkup(tree);
    assert.deepEqual(
      deleteRequestsAfterRestoreTest.map(([, options]) => options.method),
      ["DELETE", "PATCH"]
    );
    assert.match(html, /Active \(1\)/);
    assert.match(html, /TR000001/);
    assert.doesNotMatch(html, /TR000002/);
    assert.match(html, />View</);
    assert.doesNotMatch(html, />Restore</);
  } finally {
    if (savedWindowAfterRestoreTest === undefined) delete globalThis.window;
    else globalThis.window = savedWindowAfterRestoreTest;
    globalThis.fetch = savedFetchAfterRestoreTest;
  }
});
