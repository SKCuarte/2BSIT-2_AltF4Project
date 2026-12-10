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
const detailHelpers = loadTypeScript(
  fileURLToPath(new URL("./sales-details.ts", import.meta.url)),
  {}
);
const apiHelpers = loadTypeScript(
  fileURLToPath(new URL("./sales-details-api.ts", import.meta.url)),
  {
    "next/server": {
      NextResponse: { json: (body, init) => Response.json(body, init) },
    },
  }
);

function createAdmin(dataByTable = {}, rpcResult = { data: true, error: null }) {
  const calls = [];
  const rpcCalls = [];
  const admin = {
    async rpc(name, args) {
      rpcCalls.push({ name, args });
      return rpcResult;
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
        in(column, values) {
          call.filters.push((row) => values.includes(row[column]));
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
          const rows = [...(dataByTable[table] ?? [])]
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

function loadRoutes({
  role = "User",
  status = "ok",
  allowedActions = [
    "VIEW_SALE_DETAIL",
    "ADD_SALE_DETAIL",
    "EDIT_SALE_DETAIL",
    "DELETE_SALE_DETAIL",
  ],
  authUserId = "00000000-0000-4000-8000-000000000021",
  dataByTable = {},
  rpcResult,
} = {}) {
  const { admin, calls, rpcCalls } = createAdmin(dataByTable, rpcResult);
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
    "@/lib/sales-details": detailHelpers,
    "@/lib/sales-details-api": apiHelpers,
  };
  const root = loadTypeScript(
    fileURLToPath(new URL("../app/api/sales/[transno]/details/route.ts", import.meta.url)),
    imports
  );
  const record = loadTypeScript(
    fileURLToPath(new URL("../app/api/sales/[transno]/details/[productId]/route.ts", import.meta.url)),
    imports
  );
  return { ...root, ...record, calls, rpcCalls };
}

const saleParams = { params: Promise.resolve({ transno: "TR000001" }) };
const recordParams = {
  params: Promise.resolve({ transno: "TR000001", productId: "P-001" }),
};

function jsonRequest(method, body) {
  return new Request("http://localhost/api/sales/TR000001/details", {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

const detailFixtures = {
  sales: [{
    transno: "TR000001",
    salesdate: "2025-03-01",
    is_deleted: false,
  }],
  sales_active: [{
    transno: "TR000001",
    salesdate: "2025-03-01",
    is_deleted: false,
  }],
  salesdetail_active: [{
    transno: "TR000001",
    prodcode: "P-001",
    quantity: "2.00",
    stamp: "ADD seller 2025-02-20 10:00 AM",
  }],
  salesdetail: [
    {
      transno: "TR000001",
      prodcode: "P-001",
      quantity: "2.00",
      is_deleted: false,
      stamp: "ADD seller 2025-02-20 10:00 AM",
    },
    {
      transno: "TR000001",
      prodcode: "P-002",
      quantity: "1.00",
      is_deleted: true,
      stamp: "DELETE seller 2025-02-21 10:00 AM",
    },
  ],
  product_active: [
    {
      prodcode: "P-001",
      description: "Active Product",
      unit: "ea",
      is_deleted: false,
    },
    {
      prodcode: "P-002",
      description: "No Historical Price",
      unit: "pc",
      is_deleted: false,
    },
  ],
  product: [
    {
      prodcode: "P-001",
      description: "Active Product",
      unit: "ea",
      is_deleted: false,
    },
    {
      prodcode: "P-002",
      description: "No Historical Price",
      unit: "pc",
      is_deleted: false,
    },
  ],
  pricehist_active: [
    { prodcode: "P-001", effdate: "2025-01-01", unitprice: "10.00" },
    { prodcode: "P-001", effdate: "2025-02-15", unitprice: "12.50" },
    { prodcode: "P-001", effdate: "2025-03-02", unitprice: "99.00" },
    { prodcode: "P-002", effdate: "2025-03-02", unitprice: "45.00" },
  ],
  pricehist: [
    {
      prodcode: "P-001",
      effdate: "2025-02-20",
      unitprice: "13.00",
      is_deleted: true,
    },
  ],
};

test("Sale Details resolve the latest price effective on the sale date and calculate totals", async () => {
  const route = loadRoutes({ dataByTable: detailFixtures });
  const response = await route.GET(new Request("http://localhost"), saleParams);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(result.sale.sales_date, "2025-03-01");
  assert.equal(result.details[0].unit_price, "12.50");
  assert.equal(result.details[0].price_effective_date, "2025-02-15");
  assert.equal(result.details[0].line_amount, "25.00");
  assert.equal(result.details[0].status, "Active");
  assert.equal(Object.hasOwn(result.details[0], "stamp"), false);
  assert.equal(result.total, "25.00");
  assert.equal(
    result.products.find((product) => product.product_id === "P-002").unit_price,
    null
  );
  const priceQuery = route.calls.find((call) => call.table === "pricehist_active");
  assert.ok(priceQuery);
  assert.ok(priceQuery.filters.some((filter) =>
    filter({ prodcode: "P-001", effdate: "2025-02-15" })
  ));
  const detailQuery = route.calls.find((call) => call.table === "salesdetail_active");
  assert.ok(detailQuery);
  assert.equal(detailQuery.columns.includes("stamp"), false);
});

test("Admin and Superadmin receive Sale Detail Stamp values", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const route = loadRoutes({ role, dataByTable: detailFixtures });
    const response = await route.GET(new Request("http://localhost"), saleParams);
    const result = await response.json();

    assert.equal(response.status, 200);
    assert.ok(route.calls.some((call) => call.table === "salesdetail"));
    assert.equal(result.details[0].stamp, "ADD seller 2025-02-20 10:00 AM");
    assert.equal(result.details[0].status, "Active");
    assert.equal(result.details[1].status, "Inactive");
    assert.equal(result.total, "25.00");
  }
});

test("Sale Detail input validates positive NUMERIC(10,2) quantities and rejects Unit Price fields", () => {
  for (const [value, expected] of [
    ["1", "1.00"],
    ["0002.5", "2.50"],
    ["0", null],
    ["-1", null],
    ["1.234", null],
    ["100000000.00", null],
    [2, null],
  ]) {
    assert.equal(detailHelpers.parseSaleDetailQuantity(value), expected);
  }

  assert.equal(
    detailHelpers.parseSaleDetailInput({
      product_id: "P-001",
      quantity: "1",
      unit_price: "0.01",
    }).input,
    null
  );
});

test("Add Sale Detail uses the server RPC and never sends client Unit Price", async () => {
  const route = loadRoutes();
  const response = await route.POST(
    jsonRequest("POST", {
      product_id: "P-001",
      quantity: "2.5",
    }),
    saleParams
  );

  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { success: true });
  assert.deepEqual(route.rpcCalls, [{
    name: "manage_sales_detail",
    args: {
      p_action: "ADD",
      p_transno: "TR000001",
      p_old_prodcode: null,
      p_new_prodcode: "P-001",
      p_quantity: "2.50",
      p_actor_auth_user_id: "00000000-0000-4000-8000-000000000021",
    },
  }]);
});

test("Add rejects invalid Product data and client-supplied Unit Price before database access", async () => {
  for (const body of [
    { product_id: "", quantity: "1" },
    { product_id: "TOOLONG", quantity: "1" },
    { product_id: "P-001", quantity: "1", unit_price: "0.01" },
  ]) {
    const route = loadRoutes();
    const response = await route.POST(jsonRequest("POST", body), saleParams);

    assert.equal(response.status, 400);
    assert.deepEqual(route.rpcCalls, []);
  }
});

test("Add rejects when no applicable historical price exists", async () => {
  const route = loadRoutes({
    rpcResult: {
      data: null,
      error: { code: "P0001" },
    },
  });
  const response = await route.POST(
    jsonRequest("POST", { product_id: "P-002", quantity: "1" }),
    saleParams
  );

  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), {
    error: "No applicable historical price exists for this Product on the Sales Date.",
  });
});

test("Edit updates Product and Quantity through the actor-aware RPC", async () => {
  const route = loadRoutes();
  const response = await route.PUT(
    jsonRequest("PUT", { product_id: "P-002", quantity: "3.25" }),
    recordParams
  );

  assert.equal(response.status, 200);
  assert.deepEqual(route.rpcCalls[0], {
    name: "manage_sales_detail",
    args: {
      p_action: "EDIT",
      p_transno: "TR000001",
      p_old_prodcode: "P-001",
      p_new_prodcode: "P-002",
      p_quantity: "3.25",
      p_actor_auth_user_id: "00000000-0000-4000-8000-000000000021",
    },
  });
});

test("Delete delegates soft deletion to the audited database function", async () => {
  const route = loadRoutes();
  const response = await route.DELETE(new Request("http://localhost"), recordParams);

  assert.equal(response.status, 200);
  assert.deepEqual(route.rpcCalls[0], {
    name: "manage_sales_detail",
    args: {
      p_action: "DELETE",
      p_transno: "TR000001",
      p_old_prodcode: "P-001",
      p_new_prodcode: null,
      p_quantity: null,
      p_actor_auth_user_id: "00000000-0000-4000-8000-000000000021",
    },
  });
});

test("Sale Detail restore uses the existing Delete right and is Admin/Superadmin-only", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const route = loadRoutes({ role });
    const response = await route.PATCH(new Request("http://localhost"), recordParams);

    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { success: true });
    assert.deepEqual(route.rpcCalls, [{
      name: "restore_sales_detail",
      args: {
        p_transno: "TR000001",
        p_prodcode: "P-001",
        p_actor_auth_user_id: "00000000-0000-4000-8000-000000000021",
      },
    }]);
  }

  const userRoute = loadRoutes({ role: "User" });
  const userResponse = await userRoute.PATCH(
    new Request("http://localhost"),
    recordParams
  );
  assert.equal(userResponse.status, 403);
  assert.deepEqual(userRoute.rpcCalls, []);

  const deniedAdminRoute = loadRoutes({
    role: "Admin",
    allowedActions: [],
  });
  const deniedAdminResponse = await deniedAdminRoute.PATCH(
    new Request("http://localhost"),
    recordParams
  );
  assert.equal(deniedAdminResponse.status, 403);
  assert.deepEqual(deniedAdminRoute.rpcCalls, []);
});

test("Sale Detail actions require their exact existing permission", async () => {
  const routes = loadRoutes({ allowedActions: [] });
  const addResponse = await routes.POST(
    jsonRequest("POST", { product_id: "P-001", quantity: "1" }),
    saleParams
  );
  const editResponse = await routes.PUT(
    jsonRequest("PUT", { product_id: "P-001", quantity: "1" }),
    recordParams
  );
  const deleteResponse = await routes.DELETE(
    new Request("http://localhost"),
    recordParams
  );

  assert.deepEqual(
    [addResponse.status, editResponse.status, deleteResponse.status],
    [403, 403, 403]
  );
  assert.deepEqual(routes.rpcCalls, []);
});

test("Sale Detail status tabs count and filter Active, Inactive, and All rows", () => {
  const details = [
    { product_id: "P-001", status: "Active" },
    { product_id: "P-002", status: "Inactive" },
    { product_id: "P-003", status: "Active" },
  ];

  assert.deepEqual(detailHelpers.getSaleDetailStatusCounts(details), {
    active: 2,
    inactive: 1,
    all: 3,
  });
  assert.deepEqual(
    detailHelpers.filterSaleDetailsByStatus(details, "active")
      .map((detail) => detail.product_id),
    ["P-001", "P-003"]
  );
  assert.deepEqual(
    detailHelpers.filterSaleDetailsByStatus(details, "inactive")
      .map((detail) => detail.product_id),
    ["P-002"]
  );
  assert.deepEqual(
    detailHelpers.filterSaleDetailsByStatus(details, "all"),
    details
  );
});

test("Sale Details restore inactive rows and confirm deletion with a popup", async () => {
  const active = {
    product_id: "P-001",
    product_name: "Active Product",
    unit: "ea",
    quantity: "2.00",
    unit_price: "12.50",
    price_effective_date: "2025-02-15",
    line_amount: "25.00",
    status: "Active",
    stamp: "ADD seller",
    product_active: true,
  };
  const inactive = {
    ...active,
    product_id: "P-002",
    product_name: "Inactive Product",
    status: "Inactive",
    stamp: "DELETE seller",
  };
  const states = [];
  let stateIndex = 0;
  const component = loadTypeScript(
    fileURLToPath(new URL("../components/sales-details.tsx", import.meta.url)),
    {
      react: {
        useEffect() {},
        useState(initialValue) {
          const index = stateIndex++;
          if (!(index in states)) states[index] = initialValue;
          return [states[index], (value) => {
            states[index] = typeof value === "function" ? value(states[index]) : value;
          }];
        },
      },
      "react/jsx-runtime": require("react/jsx-runtime"),
      "@/lib/product-list": {
        formatProductPrice: (price) => price ?? "—",
      },
      "@/lib/sales-details": detailHelpers,
    },
    true
  );
  const data = {
    sale: {
      trans_no: "TR000001",
      sales_date: "2025-03-01",
      status: "Active",
    },
    details: [active, inactive],
    products: [],
    total: "25.00",
  };
  states[0] = data;
  const render = () => {
    stateIndex = 0;
    return component.SalesDetails({
      sale: data.sale,
      role: "Admin",
      canAddSaleDetail: false,
      canEditSaleDetail: true,
      canDeleteSaleDetail: true,
      canRestoreSaleDetail: true,
      onClose() {},
      onChanged() {},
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
  let html = ReactDOMServer.renderToStaticMarkup(tree);
  assert.match(html, /Active \(1\)/);
  assert.match(html, /Inactive \(1\)/);
  assert.match(html, /All \(2\)/);

  const inactiveFilter = findElement(
    tree,
    (node) => node.type === "button" &&
      textContent(node).trim() === "Inactive (1)"
  );
  assert.ok(inactiveFilter);
  inactiveFilter.props.onClick();
  tree = render();
  html = ReactDOMServer.renderToStaticMarkup(tree);
  assert.match(html, /P-002/);
  assert.doesNotMatch(html, /P-001/);
  assert.match(html, /class="um-action um-action-restore"[^>]*>Restore/);
  assert.doesNotMatch(html, />Edit</);
  assert.doesNotMatch(html, />Delete</);

  const activeFilter = findElement(
    tree,
    (node) => node.type === "button" &&
      textContent(node).trim() === "Active (1)"
  );
  assert.ok(activeFilter);
  activeFilter.props.onClick();

  const savedWindow = globalThis.window;
  const savedFetch = globalThis.fetch;
  const confirmations = [];
  const deleteRequests = [];
  let shouldConfirm = false;
  try {
    globalThis.window = {
      confirm(message) {
        confirmations.push(message);
        return shouldConfirm;
      },
    };
    globalThis.fetch = async (...args) => {
      deleteRequests.push(args);
      active.status = args[1].method === "DELETE" ? "Inactive" : "Active";
      return { ok: true, json: async () => ({ success: true }) };
    };
    tree = render();
    const deleteButton = findElement(
      tree,
      (node) => node.type === "button" && textContent(node).trim() === "Delete"
    );
    assert.ok(deleteButton);
    deleteButton.props.onClick();
    assert.deepEqual(deleteRequests, []);
    shouldConfirm = true;
    deleteButton.props.onClick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.deepEqual(confirmations, [
      "Mark this Sale Detail as inactive?",
      "Mark this Sale Detail as inactive?",
    ]);
    assert.deepEqual(deleteRequests.map(([path, options]) => [
      path,
      options.method,
    ]), [[
      "/api/sales/TR000001/details/P-001",
      "DELETE",
    ]]);

    tree = render();
    html = ReactDOMServer.renderToStaticMarkup(tree);
    assert.match(html, /Inactive \(2\)/);
    assert.match(html, /aria-pressed="true"[^>]*>Inactive \(2\)/);
    assert.doesNotMatch(html, />Edit</);
    assert.doesNotMatch(html, />Delete</);
    assert.match(html, /class="um-action um-action-restore"[^>]*>Restore/);

    tree = render();
    const restoreButton = findElement(
      tree,
      (node) => node.type === "button" &&
        node.props["aria-label"] === "Restore P-001"
    );
    assert.ok(restoreButton);
    restoreButton.props.onClick();
    await new Promise((resolve) => setTimeout(resolve, 0));
    tree = render();
    html = ReactDOMServer.renderToStaticMarkup(tree);
    assert.deepEqual(deleteRequests.map(([, options]) => options.method), [
      "DELETE",
      "PATCH",
    ]);
    assert.match(html, /Active \(1\)/);
    assert.match(html, /P-001/);
    assert.doesNotMatch(html, /P-002/);
    assert.match(html, />Edit</);
    assert.match(html, />Delete</);
  } finally {
    if (savedWindow === undefined) delete globalThis.window;
    else globalThis.window = savedWindow;
    globalThis.fetch = savedFetch;
  }
});

test("Sale Details render role-specific Stamp columns in the required order", () => {
  const detail = {
    product_id: "P-001",
    product_name: "Active Product",
    unit: "ea",
    quantity: "2.00",
    unit_price: "12.50",
    price_effective_date: "2025-02-15",
    line_amount: "25.00",
    status: "Active",
    product_active: true,
  };
  const data = {
    sale: {
      trans_no: "TR000001",
      sales_date: "2025-03-01",
      status: "Active",
    },
    details: [{ ...detail, stamp: "ADD seller 2025-02-20 10:00 AM" }],
    products: [{
      product_id: "P-001",
      product_name: "Active Product",
      unit: "ea",
      unit_price: "12.50",
      price_effective_date: "2025-02-15",
    }],
    total: "25.00",
  };

  function render(role) {
    const states = [data, false, "", "", 0, false, null, "", "", false, null, false];
    let stateIndex = 0;
    const component = loadTypeScript(
      fileURLToPath(new URL("../components/sales-details.tsx", import.meta.url)),
      {
        react: {
          useEffect() {},
          useState(initialValue) {
            const index = stateIndex++;
            if (states[index] === undefined) states[index] = initialValue;
            return [states[index], () => {}];
          },
        },
        "react/jsx-runtime": require("react/jsx-runtime"),
        "@/lib/product-list": {
          formatProductPrice: (price) => price ?? "—",
        },
        "@/lib/sales-details": detailHelpers,
      },
      true
    );
    stateIndex = 0;
    return ReactDOMServer.renderToStaticMarkup(component.SalesDetails({
      sale: {
        trans_no: "TR000001",
        sales_date: "2025-03-01",
        status: "Active",
      },
      role,
      canAddSaleDetail: false,
      canEditSaleDetail: false,
      canDeleteSaleDetail: false,
      onClose() {},
      onChanged() {},
    }));
  }

  const userHtml = render("User");
  assert.doesNotMatch(userHtml, /Stamp|ADD seller/);
  const userColumns = ["Product", "Qty", "Unit Price", "Line Total", "Status", "Actions"];
  const userPositions = userColumns.map((label) =>
    userHtml.indexOf(`<th scope="col">${label}</th>`)
  );
  assert.ok(userPositions.every((position) => position >= 0));
  assert.deepEqual(userPositions, [...userPositions].sort((a, b) => a - b));

  for (const role of ["Admin", "Superadmin"]) {
    const html = render(role);
    assert.match(html, /Stamp/);
    assert.match(html, /ADD seller/);
    const columns = [
      "Product",
      "Qty",
      "Unit Price",
      "Line Total",
      "Status",
      "Stamp",
      "Actions",
    ];
    const positions = columns.map((label) =>
      html.indexOf(`<th scope="col">${label}</th>`)
    );
    assert.ok(positions.every((position) => position >= 0));
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  }
});

test("Sale Details opens an Add Line form with the sale and current price", () => {
  const data = {
    sale: {
      trans_no: "TR000125",
      sales_date: "2026-12-09",
      status: "Active",
    },
    details: [{
      product_id: "P-001",
      product_name: "Existing Item",
      unit: "ea",
      quantity: "1.00",
      unit_price: "10.00",
      price_effective_date: "2026-12-01",
      line_amount: "10.00",
      status: "Active",
      product_active: true,
    }],
    products: [{
      product_id: "P-002",
      product_name: "Steel Bracket Heavy",
      unit: "pcs",
      unit_price: "45.00",
      price_effective_date: "2026-12-01",
    }],
    total: "0.00",
  };
  const states = [data, false, "", "", 0, false, null, "", "", false, false];
  let stateIndex = 0;
  const component = loadTypeScript(
    fileURLToPath(new URL("../components/sales-details.tsx", import.meta.url)),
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
      "@/lib/product-list": {
        formatProductPrice: (price) => price === null ? "—" : `$${price}`,
      },
      "@/lib/sales-details": detailHelpers,
    },
    true
  );
  const render = () => {
    stateIndex = 0;
    return component.SalesDetails({
      sale: {
        trans_no: "TR000125",
        sales_date: "2026-12-09",
        status: "Active",
      },
      role: "User",
      canAddSaleDetail: true,
      canEditSaleDetail: true,
      canDeleteSaleDetail: true,
      onClose() {},
      onChanged() {},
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
  const addLineButton = findElement(
    tree,
    (node) => node.type === "button" && textContent(node).trim().endsWith("Add Line")
  );
  assert.ok(addLineButton);
  addLineButton.props.onClick();
  tree = render();

  const productSelect = findElement(
    tree,
    (node) => node.type === "select" && node.props["aria-label"] === "Product"
  );
  assert.ok(productSelect);
  productSelect.props.onChange({ target: { value: "P-002" } });
  tree = render();
  const html = ReactDOMServer.renderToStaticMarkup(tree);

  assert.match(html, /role="dialog"/);
  assert.match(html, /Add Line Item/);
  assert.match(html, /Product and quantity/);
  assert.match(html, /Transaction No\./);
  assert.match(html, /TR000125/);
  assert.match(html, /P-002 — Steel Bracket Heavy \(pcs\)/);
  assert.match(html, /Quantity/);
  assert.match(html, /Current unit price as of sale date: \$45\.00/);
  assert.match(html, /aria-label="Close Add Line form"/);
  const actionButtons = [];
  const collectButtons = (node) => {
    if (!node || typeof node !== "object") return;
    if (node.type === "button") actionButtons.push(node);
    const children = node.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
      collectButtons(child);
    }
  };
  collectButtons(tree);
  const editButton = actionButtons.find(
    (button) => textContent(button).trim() === "Edit"
  );
  const deleteButton = actionButtons.find(
    (button) => textContent(button).trim() === "Delete"
  );
  assert.ok(editButton.props.className.includes("um-action"));
  assert.ok(deleteButton.props.className.includes("um-action-block"));
});
