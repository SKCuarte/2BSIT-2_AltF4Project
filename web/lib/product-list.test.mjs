import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ReactDOMServer = require("react-dom/server");

function loadTypeScript(filePath, imports) {
  const source = readFileSync(filePath, "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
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

const productList = loadTypeScript(
  fileURLToPath(new URL("./product-list.ts", import.meta.url)),
  {}
);

const databaseProducts = [
  {
    prodcode: "P-007",
    description: "Hydraulic Fluid",
    unit: "ltr",
    is_deleted: true,
    status: "Inactive",
    stamp: "DELETED test",
  },
  {
    prodcode: "P-006",
    description: "Precision Valve",
    unit: "ea",
    is_deleted: false,
    status: "Active",
    stamp: "EDITED test",
  },
  {
    prodcode: "P-003",
    description: "Copper Tubing",
    unit: "mtr",
    is_deleted: false,
    status: "Active",
    stamp: "CREATED test",
  },
];

const priceHistory = [
  { prodcode: "P-006", effdate: "2020-01-01", unitprice: "18.00", is_deleted: false },
  { prodcode: "P-006", effdate: "2025-01-01", unitprice: "20.00", is_deleted: false },
  { prodcode: "P-006", effdate: "2026-01-01", unitprice: "25.00", is_deleted: true },
  { prodcode: "P-006", effdate: "2999-01-01", unitprice: "99.00", is_deleted: false },
  { prodcode: "P-007", effdate: "2025-01-01", unitprice: "50.00", is_deleted: false },
  { prodcode: "P-007", effdate: "2999-01-01", unitprice: "60.00", is_deleted: false },
];

const productRightByAction = {
  ADD: "PRODUCT_ADD",
  EDIT: "PRODUCT_EDIT",
  DELETE: "PRODUCT_DELETE",
};

function isProductActionAllowed(role, rights, action) {
  return role === "Admin" || role === "Superadmin" ||
    rights.includes(productRightByAction[action]);
}

function createProductRoute({
  role = "Admin",
  accessStatus = "ok",
  currentDate,
  historyRows = priceHistory,
} = {}) {
  const calls = [];
  const historyCalls = [];
  const admin = {
    from(table) {
      if (table === "pricehist") {
        const call = {
          productCodes: [],
          targetDate: "",
          filters: [],
          orders: [],
        };
        historyCalls.push(call);

        const query = {
          select() {
            return query;
          },
          in(column, values) {
            assert.equal(column, "prodcode");
            call.productCodes = values;
            return query;
          },
          eq(column, value) {
            call.filters.push([column, value]);
            return query;
          },
          lte(column, value) {
            assert.equal(column, "effdate");
            call.targetDate = value;
            return query;
          },
          order(column, options) {
            call.orders.push([column, options]);
            return query;
          },
          then(resolve, reject) {
            const matches = historyRows
              .filter((price) =>
                call.productCodes.includes(price.prodcode) &&
                call.filters.every(([column, value]) => price[column] === value) &&
                price.effdate <= call.targetDate
              )
              .sort((left, right) =>
                right.effdate.localeCompare(left.effdate)
              );
            return Promise.resolve({ data: matches, error: null }).then(
              resolve,
              reject
            );
          },
        };
        return query;
      }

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
          const matches = databaseProducts.filter((product) =>
            call.filters.every(([column, value]) => product[column] === value) &&
            (
              call.searches.length === 0 ||
              call.searches.some(([column, pattern]) => {
                const keyword = pattern.slice(1, -1).replace(/\\([\\%_])/g, "$1");
                return String(product[column] ?? "")
                  .toLowerCase()
                  .includes(keyword.toLowerCase());
              })
            )
          );
          return Promise.resolve({
            data: matches.map((product) =>
              Object.fromEntries(
                call.columns.split(",").map((column) => [column, product[column]])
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
    fileURLToPath(new URL("../app/api/products/route.ts", import.meta.url)),
    {
      "next/server": {
        NextResponse: { json: (body, init) => Response.json(body, init) },
      },
      "@/lib/require-right": {
        requireRight: async (module) =>
          accessStatus === "ok"
            ? { status: "ok", role, admin, requestedModule: module }
            : { status: accessStatus },
      },
      "@/lib/product-list": {
        ...productList,
        getManilaBusinessDate: currentDate
          ? () => productList.getManilaBusinessDate(currentDate)
          : productList.getManilaBusinessDate,
      },
    }
  );

  return { GET: route.GET, calls, historyCalls };
}

test("Product status counts and search use only existing product fields", () => {
  const products = databaseProducts.map((product) => ({
    product_id: product.prodcode,
    product_name: product.description,
    unit: product.unit,
    unit_price: null,
    status: product.is_deleted ? "Inactive" : "Active",
  }));
  assert.deepEqual(productList.getProductStatusCounts(products), {
    active: 2,
    inactive: 1,
    all: 3,
  });

  assert.deepEqual(
    productList.filterProducts(products, "active", " p-003 ").map((product) => product.product_id),
    ["P-003"]
  );
  assert.deepEqual(
    productList.filterProducts(products, "all", "valve").map((product) => product.product_id),
    ["P-006"]
  );
  assert.deepEqual(
    productList.filterProducts(products, "all", "ltr").map((product) => product.product_id),
    ["P-007"]
  );
  assert.deepEqual(
    productList.filterProducts(products, "inactive", "").map((product) => product.product_id),
    ["P-007"]
  );
  assert.equal(productList.formatProductPrice("100.00"), "$100.00");
  assert.equal(productList.formatProductPrice(null), "—");
});

test("Product columns expose status and audit stamp only to Admin and Superadmin", () => {
  const ordinaryColumns = productList.getProductColumns("User").map((column) => column.key);
  assert.deepEqual(ordinaryColumns, [
    "product_id",
    "product_name",
    "unit",
    "unit_price",
  ]);
  for (const role of ["Admin", "Superadmin"]) {
    const columns = productList.getProductColumns(role).map((column) => column.key);
    assert.ok(columns.includes("status"));
    assert.ok(columns.includes("stamp"));
  }
});

test("Manila business date handles UTC and Manila calendar boundaries", () => {
  assert.equal(
    productList.getManilaBusinessDate(new Date("2026-12-07T20:27:00.000Z")),
    "2026-12-08"
  );
  assert.equal(
    productList.getManilaBusinessDate(new Date("2026-12-08T00:27:00.000Z")),
    "2026-12-08"
  );
  assert.equal(
    productList.getManilaBusinessDate(new Date("2026-12-07T15:59:59.000Z")),
    "2026-12-07"
  );
  assert.equal(
    productList.getManilaBusinessDate(new Date("2026-12-07T16:00:00.000Z")),
    "2026-12-08"
  );
});

test("Product API returns sorted status-filtered rows and latest applicable prices", async () => {
  const { GET, calls, historyCalls } = createProductRoute({
    currentDate: new Date("2026-12-07T20:27:00.000Z"),
  });
  const response = await GET(
    new Request("http://localhost/api/products?status=all")
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(
    body.products.map((product) => product.product_id),
    ["P-003", "P-006", "P-007"]
  );
  assert.equal(body.products[0].unit_price, null);
  assert.equal(body.products[1].unit_price, "20.00");
  assert.equal(body.products[2].unit_price, "50.00");
  assert.deepEqual(
    calls.map((call) => call.filters),
    [[]]
  );
  assert.equal(calls[0].table, "product");
  assert.equal(calls[0].columns, "prodcode,description,unit,is_deleted,stamp");
  assert.deepEqual(calls[0].orders, [["prodcode", { ascending: true }]]);
  assert.deepEqual(historyCalls[0].productCodes, ["P-003", "P-006", "P-007"]);
  assert.equal(historyCalls[0].targetDate, "2026-12-08");
  assert.deepEqual(historyCalls[0].filters, [["is_deleted", false]]);
  assert.deepEqual(historyCalls[0].orders, [
    ["effdate", { ascending: false }],
  ]);

  const inactive = createProductRoute();
  const inactiveResponse = await inactive.GET(
    new Request("http://localhost/api/products?status=inactive")
  );
  const inactiveBody = await inactiveResponse.json();
  assert.equal(inactiveResponse.status, 200);
  assert.deepEqual(
    inactiveBody.products.map((product) => product.product_id),
    ["P-007"]
  );
  assert.equal(inactiveBody.products[0].status, "Inactive");
  assert.equal(inactiveBody.products[0].unit_price, "50.00");
  assert.deepEqual(inactive.calls[0].filters, [["is_deleted", true]]);
  assert.deepEqual(inactive.historyCalls[0].productCodes, ["P-007"]);
});

test("Product API includes today's price, excludes future/deleted prices, and prices inactive products", async () => {
  const { GET, historyCalls } = createProductRoute({
    currentDate: new Date("2026-12-07T20:27:00.000Z"),
    historyRows: [
      { prodcode: "P-006", effdate: "2026-12-07", unitprice: "15.00", is_deleted: false },
      { prodcode: "P-006", effdate: "2026-12-08", unitprice: "20.00", is_deleted: false },
      { prodcode: "P-006", effdate: "2026-12-09", unitprice: "30.00", is_deleted: false },
      { prodcode: "P-007", effdate: "2026-12-06", unitprice: "45.00", is_deleted: false },
      { prodcode: "P-007", effdate: "2026-12-07", unitprice: "55.00", is_deleted: true },
      { prodcode: "P-007", effdate: "2026-12-09", unitprice: "70.00", is_deleted: false },
    ],
  });
  const response = await GET(
    new Request("http://localhost/api/products?status=all")
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(historyCalls[0].targetDate, "2026-12-08");
  assert.deepEqual(historyCalls[0].filters, [["is_deleted", false]]);
  assert.deepEqual(historyCalls[0].orders, [
    ["effdate", { ascending: false }],
  ]);
  assert.equal(
    body.products.find((product) => product.product_id === "P-006").unit_price,
    "20.00"
  );
  assert.equal(
    body.products.find((product) => product.product_id === "P-007").status,
    "Inactive"
  );
  assert.equal(
    body.products.find((product) => product.product_id === "P-007").unit_price,
    "45.00"
  );
});

test("Product API searches code, description, and unit with status filters", async () => {
  const codeSearch = createProductRoute();
  const codeResponse = await codeSearch.GET(
    new Request("http://localhost/api/products?status=active&search=P-003")
  );
  assert.deepEqual(
    (await codeResponse.json()).products.map((product) => product.product_id),
    ["P-003"]
  );
  assert.deepEqual(
    codeSearch.calls.map((call) => call.searches[0][0]),
    ["prodcode", "description", "unit"]
  );
  assert.ok(codeSearch.calls.every((call) =>
    call.filters.some(([column, value]) => column === "is_deleted" && value === false)
  ));

  const nameSearch = createProductRoute();
  const nameResponse = await nameSearch.GET(
    new Request("http://localhost/api/products?status=all&search=valve")
  );
  assert.deepEqual(
    (await nameResponse.json()).products.map((product) => product.product_id),
    ["P-006"]
  );

  const unitSearch = createProductRoute();
  const unitResponse = await unitSearch.GET(
    new Request("http://localhost/api/products?status=inactive&search=ltr")
  );
  assert.deepEqual(
    (await unitResponse.json()).products.map((product) => product.product_id),
    ["P-007"]
  );
});

test("ordinary Product users receive only active rows and no administrative fields", async () => {
  const { GET, calls } = createProductRoute({ role: "User" });
  const response = await GET(
    new Request("http://localhost/api/products?status=active")
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.ok(body.products.every((product) =>
    !("status" in product) && !("stamp" in product)
  ));
  assert.ok(body.products.every((product) => product.status === undefined));
  assert.equal(calls[0].columns, "prodcode,description,unit");
  assert.ok(calls[0].filters.some(([column, value]) =>
    column === "is_deleted" && value === false
  ));

  const inactiveResponse = await GET(
    new Request("http://localhost/api/products?status=inactive")
  );
  assert.equal(inactiveResponse.status, 403);
  assert.equal(calls.length, 1);
  assert.equal((await GET(
    new Request("http://localhost/api/products?status=all")
  )).status, 403);
  assert.equal(calls.length, 1);
});

test("Admin and Superadmin can retrieve every Product status", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const { GET, calls } = createProductRoute({ role });
    const response = await GET(
      new Request("http://localhost/api/products?status=all")
    );
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.deepEqual(calls[0].filters, []);
    assert.deepEqual(
      body.products.map((product) => product.status),
      ["Active", "Active", "Inactive"]
    );
    assert.ok(body.products.every((product) => typeof product.stamp === "string"));
  }
});

test("Product API authorization and invalid filters fail before data access", async () => {
  const unauthenticated = createProductRoute({ accessStatus: "unauthenticated" });
  const unauthenticatedResponse = await unauthenticated.GET(
    new Request("http://localhost/api/products")
  );
  assert.equal(unauthenticatedResponse.status, 401);
  assert.equal(unauthenticated.calls.length, 0);

  const forbidden = createProductRoute({ accessStatus: "forbidden" });
  const forbiddenResponse = await forbidden.GET(
    new Request("http://localhost/api/products")
  );
  assert.equal(forbiddenResponse.status, 403);
  assert.equal(forbidden.calls.length, 0);

  const invalid = createProductRoute();
  const invalidResponse = await invalid.GET(
    new Request("http://localhost/api/products?status=unknown")
  );
  assert.equal(invalidResponse.status, 400);
  assert.equal(invalid.calls.length, 0);
});

function renderProductListWithRights(role, rights) {
  const states = [
    [
      {
        product_id: "P-100",
        product_name: "Active item",
        unit: "pc",
        unit_price: "20.00",
        status: "Active",
        stamp: "EDITED test",
      },
      {
        product_id: "P-101",
        product_name: "Inactive item",
        unit: "pc",
        unit_price: "50.00",
        status: "Inactive",
        stamp: "DELETED test",
      },
    ],
    "all",
    "",
    false,
    "",
    null,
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
    fileURLToPath(new URL("../components/product-list.tsx", import.meta.url)),
    {
      react: {
        useEffect() {},
        useState() {
          return [states[stateIndex++], () => {}];
        },
      },
      "react/jsx-runtime": require("react/jsx-runtime"),
      "@/lib/product-list": productList,
      "@/components/price-history": { PriceHistory: () => null },
    }
  );
  const isAdministrator = role === "Admin" || role === "Superadmin";

  return ReactDOMServer.renderToStaticMarkup(
    component.ProductList({
      role,
      canAddProduct: rights.includes("PRODUCT_ADD"),
      canEditProduct: rights.includes("PRODUCT_EDIT"),
      canDeleteProduct: rights.includes("PRODUCT_DELETE"),
      canRestoreProduct: isAdministrator,
      canAddPrice: rights.includes("PRICE_ADD"),
      canEditPrice: rights.includes("PRICE_EDIT"),
      canDeletePrice: rights.includes("PRICE_DELETE"),
      canRestorePrice: isAdministrator,
    })
  );
}

test("Product Management shows authorized Delete/Restore controls and an enabled Prices action", () => {
  const html = renderProductListWithRights("Admin", [
    "PRODUCT_ADD",
    "PRODUCT_EDIT",
    "PRODUCT_DELETE",
    "PRICE_ADD",
    "PRICE_EDIT",
    "PRICE_DELETE",
  ]);

  assert.match(html, /Product Management/);
  assert.match(html, /Add Product/);
  assert.match(html, /Current Price/);
  assert.match(html, /<th[^>]*>Actions<\/th>/);
  assert.match(html, /<td>\$20\.00<\/td>/);
  assert.match(html, /<td>\$50\.00<\/td>/);
  assert.match(html, /<button[^>]*>[\s\S]*Add Product[\s\S]*<\/button>/);
  assert.match(html, /<button class="um-action" type="button">Prices<\/button>/);
  assert.match(html, /<button[^>]*>Edit<\/button>/);
  assert.match(html, /<button class="um-action um-action-block um-action-no-hover"[^>]*>Delete<\/button>/);
  assert.match(html, /<button class="um-action um-action-restore um-action-no-hover"[^>]*>Restore<\/button>/);
  assert.equal((html.match(/<button[^>]*disabled=\"\"/g) ?? []).length, 0);
});

test("Product Management hides ungranted actions and reserves Restore for Admin roles", () => {
  const controls = [
    { right: "PRODUCT_ADD", pattern: /Add Product/ },
    { right: "PRODUCT_EDIT", pattern: /<button[^>]*>Edit<\/button>/ },
    {
      right: "PRODUCT_DELETE",
      pattern: /<button class="um-action um-action-block um-action-no-hover"[^>]*>Delete<\/button>/,
    },
  ];
  const moduleRights = [
    ...controls.map((control) => control.right),
    "PRICE_ADD",
    "PRICE_EDIT",
    "PRICE_DELETE",
  ];

  for (const grant of moduleRights) {
    const html = renderProductListWithRights("User", [grant]);
    for (const control of controls) {
      assert.equal(
        control.pattern.test(html),
        grant === control.right,
        `${grant} should ${grant === control.right ? "" : "not "}show ${control.right}`
      );
    }
    assert.match(html, /<button class="um-action" type="button">Prices<\/button>/);
    assert.doesNotMatch(html, /um-action-restore[^>]*>Restore<\/button>/);
  }

  for (const role of ["Admin", "Superadmin"]) {
    const html = renderProductListWithRights(role, moduleRights);
    for (const control of controls) {
      assert.match(html, control.pattern, `${role} should show ${control.right}`);
    }
    assert.match(html, /um-action-restore[^>]*>Restore<\/button>/);
  }
});

function createProductMutationRoute({
  role = "Admin",
  accessStatus = "ok",
  rights = [],
  authUserId = "product-actor-id",
  existingProduct = null,
} = {}) {
  const calls = [];
  const existing = {
    data: existingProduct ? { prodcode: existingProduct } : null,
    error: null,
  };
  let savedRow = {
    prodcode: "P-100",
    description: "Packing Tape",
    unit: "pkg",
    is_deleted: false,
    status: "Active",
    stamp: "CREATED test",
  };

  const admin = {
    async rpc(name, args) {
      const call = { operation: "rpc", name, args };
      calls.push(call);
      if (args.p_action === "ADD") {
        savedRow = {
          ...savedRow,
          prodcode: args.p_prodcode,
          description: args.p_description,
          unit: args.p_unit,
          stamp: "ADD test",
        };
      } else {
        savedRow = {
          ...savedRow,
          description: args.p_description,
          unit: args.p_unit,
          stamp: "EDITED test",
        };
      }
      return { data: { ...savedRow }, error: null };
    },
    from(table) {
      assert.equal(table, "product");
      const call = { operation: "", filters: [], payload: null, columns: "" };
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
        maybeSingle() {
          if (call.operation === "duplicate") {
            return Promise.resolve(existing);
          }
          if (call.operation === "insert") {
            return Promise.resolve({ data: savedRow, error: null });
          }
          if (call.operation === "update") {
            savedRow = {
              ...savedRow,
              description: call.payload.description,
              unit: call.payload.unit,
              stamp: "EDITED test",
            };
            return Promise.resolve({ data: savedRow, error: null });
          }
          return Promise.resolve({ data: null, error: null });
        },
        insert(payload) {
          call.operation = "insert";
          call.payload = payload;
          return query;
        },
        update(payload) {
          call.operation = "update";
          call.payload = payload;
          return query;
        },
      };

      return {
        select(columns) {
          if (columns === "prodcode") {
            call.operation = "duplicate";
            query.select(columns);
            return query;
          }
          return query.select(columns);
        },
        insert(payload) {
          return query.insert(payload);
        },
        update(payload) {
          return query.update(payload);
        },
      };
    },
  };

  const route = loadTypeScript(
    fileURLToPath(new URL("../app/api/products/route.ts", import.meta.url)),
    {
      "next/server": {
        NextResponse: { json: (body, init) => Response.json(body, init) },
      },
      "@/lib/require-right": {
        requireRight: async (module, action) =>
          accessStatus === "ok" && isProductActionAllowed(role, rights, action)
            ? {
                status: "ok",
                role,
                admin,
                authUserId,
                requestedModule: module,
                requestedAction: action,
              }
            : { status: accessStatus === "ok" ? "forbidden" : accessStatus },
      },
      "@/lib/product-list": productList,
    }
  );

  return { POST: route.POST, PUT: route.PUT, calls };
}

test("Product POST and PUT validate live fields and update without Price History access", async () => {
  const invalid = createProductMutationRoute();
  const invalidResponse = await invalid.POST(
    new Request("http://localhost/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_code: "P-100",
        description: "",
        unit: "box",
      }),
    })
  );
  assert.equal(invalidResponse.status, 400);
  const invalidBody = await invalidResponse.json();
  assert.equal(invalidBody.fieldErrors.description, "Description is required.");
  assert.equal(invalidBody.fieldErrors.unit, "Select one of the allowed unit values.");

  const created = createProductMutationRoute();
  const createResponse = await created.POST(
    new Request("http://localhost/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_code: "P-100",
        description: "Packing Tape",
        unit: "pkg",
      }),
    })
  );
  assert.equal(createResponse.status, 201);
  assert.equal((await createResponse.json()).product.product_id, "P-100");
  const createCall = created.calls.find((call) => call.operation === "rpc");
  assert.equal(createCall.name, "manage_product");
  assert.deepEqual(createCall.args, {
    p_action: "ADD",
    p_prodcode: "P-100",
    p_description: "Packing Tape",
    p_unit: "pkg",
    p_actor_auth_user_id: "product-actor-id",
  });
  assert.equal(created.calls.some((call) => call.table === "pricehist"), false);

  const edited = createProductMutationRoute();
  const editResponse = await edited.PUT(
    new Request("http://localhost/api/products", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_code: "P-100",
        description: "Clear Packing Tape",
        unit: "pc",
      }),
    })
  );
  assert.equal(editResponse.status, 200);
  assert.equal((await editResponse.json()).product.product_name, "Clear Packing Tape");
  const updateCall = edited.calls.find((call) => call.operation === "rpc");
  assert.equal(updateCall.name, "manage_product");
  assert.deepEqual(updateCall.args, {
    p_action: "EDIT",
    p_prodcode: "P-100",
    p_description: "Clear Packing Tape",
    p_unit: "pc",
    p_actor_auth_user_id: "product-actor-id",
  });
  assert.equal(edited.calls.some((call) => call.table === "pricehist"), false);
});

test("Product POST rejects a duplicate Product Code before inserting", async () => {
  const duplicate = createProductMutationRoute({ existingProduct: "P-100" });
  const response = await duplicate.POST(
    new Request("http://localhost/api/products", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_code: "P-100",
        description: "Duplicate Product",
        unit: "pkg",
      }),
    })
  );
  const body = await response.json();

  assert.equal(response.status, 409);
  assert.equal(body.fieldErrors.product_code, "This Product Code is already in use.");
  assert.equal(
    duplicate.calls.some((call) => call.operation === "rpc"),
    false
  );
});

test("Product mutation authorization rejects unauthenticated and forbidden requests", async () => {
  for (const accessStatus of ["unauthenticated", "forbidden"]) {
    const { POST, PUT, calls } = createProductMutationRoute({ accessStatus });
    const postResponse = await POST(
      new Request("http://localhost/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_code: "P-100",
          description: "Packing Tape",
          unit: "pkg",
        }),
      })
    );
    assert.equal(postResponse.status, accessStatus === "unauthenticated" ? 401 : 403);
    assert.equal(calls.length, 0);

    const putResponse = await PUT(
      new Request("http://localhost/api/products", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_code: "P-100",
          description: "Packing Tape",
          unit: "pkg",
        }),
      })
    );
    assert.equal(putResponse.status, accessStatus === "unauthenticated" ? 401 : 403);
    assert.equal(calls.length, 0);
  }
});

function createProductTransitionRoute({
  role = "Admin",
  accessStatus = "ok",
  rights = [],
  authUserId = "auth-actor-id",
  rpcData = true,
  rpcError = null,
} = {}) {
  const calls = [];
  const admin = {
    async rpc(name, args) {
      calls.push({ name, args });
      return { data: rpcData, error: rpcError };
    },
  };
  const route = loadTypeScript(
    fileURLToPath(new URL("../app/api/products/[productId]/route.ts", import.meta.url)),
    {
      "next/server": {
        NextResponse: { json: (body, init) => Response.json(body, init) },
      },
      "@/lib/require-right": {
        requireRight: async (_module, action) =>
          accessStatus === "ok" && isProductActionAllowed(role, rights, action)
            ? { status: "ok", role, admin, authUserId }
            : { status: accessStatus === "ok" ? "forbidden" : accessStatus },
      },
    }
  );
  return { ...route, calls };
}

function productContext(productId = "P-100") {
  return { params: Promise.resolve({ productId }) };
}

async function runProductAction(action, { role, rights }) {
  if (action === "ADD" || action === "EDIT") {
    const route = createProductMutationRoute({ role, rights });
    const isAdd = action === "ADD";
    const response = await route[isAdd ? "POST" : "PUT"](
      new Request("http://localhost/api/products", {
        method: isAdd ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_code: "P-100",
          description: isAdd ? "Packing Tape" : "Updated Tape",
          unit: "pkg",
        }),
      })
    );
    return {
      response,
      effects: route.calls,
      hasWrite: route.calls.some((call) =>
        call.operation === "rpc" &&
        call.args.p_action === (isAdd ? "ADD" : "EDIT")
      ),
    };
  }

  const route = createProductTransitionRoute({ role, rights });
  const response = await route.DELETE(
    new Request("http://localhost/api/products/P-100", { method: "DELETE" }),
    productContext()
  );
  return {
    response,
    effects: route.calls,
    hasWrite: route.calls.some(
      (call) => call.name === "set_product_deleted"
    ),
  };
}

test("Product User Add, Edit, and Delete each require their matching assigned right", async () => {
  const actions = [
    { action: "ADD", right: "PRODUCT_ADD", expectedStatus: 201 },
    { action: "EDIT", right: "PRODUCT_EDIT", expectedStatus: 200 },
    { action: "DELETE", right: "PRODUCT_DELETE", expectedStatus: 200 },
  ];
  for (const grant of [null, ...actions.map((action) => action.right)]) {
    const rights = grant ? [grant] : [];
    for (const action of actions) {
      const { response, effects, hasWrite } = await runProductAction(
        action.action,
        { role: "User", rights }
      );
      const allowed = grant === action.right;
      assert.equal(
        response.status,
        allowed ? action.expectedStatus : 403,
        `${grant ?? "no right"} attempting ${action.action}`
      );
      assert.equal(
        allowed ? hasWrite : effects.length > 0,
        allowed,
        `${grant ?? "no right"} attempting ${action.action}`
      );
    }
  }
});

test("Admin and Superadmin retain implicit Product Add, Edit, and Delete access", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    for (const action of ["ADD", "EDIT", "DELETE"]) {
      const result = await runProductAction(action, { role, rights: [] });
      assert.equal(result.response.status, action === "ADD" ? 201 : 200);
      assert.equal(result.hasWrite, true);
    }
  }
});

test("Product Delete and Restore call the atomic soft-delete RPC with server actor identity", async () => {
  const deleted = createProductTransitionRoute({
    role: "User",
    rights: ["PRODUCT_DELETE"],
  });
  const deleteResponse = await deleted.DELETE(
    new Request("http://localhost/api/products/P-100", { method: "DELETE" }),
    productContext()
  );
  assert.equal(deleteResponse.status, 200);
  assert.deepEqual(deleted.calls, [{
    name: "set_product_deleted",
    args: {
      p_prodcode: "P-100",
      p_is_deleted: true,
      p_actor_auth_user_id: "auth-actor-id",
    },
  }]);

  const restored = createProductTransitionRoute();
  const restoreResponse = await restored.PATCH(
    new Request("http://localhost/api/products/P-100", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_deleted: false }),
    }),
    productContext()
  );
  assert.equal(restoreResponse.status, 200);
  assert.deepEqual(restored.calls[0], {
    name: "set_product_deleted",
    args: {
      p_prodcode: "P-100",
      p_is_deleted: false,
      p_actor_auth_user_id: "auth-actor-id",
    },
  });
});

test("Product Restore is administrator-only and invalid or unauthorized transitions do not call the RPC", async () => {
  const userRestore = createProductTransitionRoute({ role: "User" });
  assert.equal(
    (await userRestore.PATCH(
      new Request("http://localhost/api/products/P-100", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_deleted: false }),
      }),
      productContext()
    )).status,
    403
  );
  assert.equal(userRestore.calls.length, 0);

  const userWithoutRight = createProductTransitionRoute({ accessStatus: "forbidden" });
  assert.equal(
    (await userWithoutRight.DELETE(
      new Request("http://localhost/api/products/P-100", { method: "DELETE" }),
      productContext()
    )).status,
    403
  );
  assert.equal(userWithoutRight.calls.length, 0);

  const invalidActor = createProductTransitionRoute({ authUserId: "" });
  assert.equal(
    (await invalidActor.DELETE(
      new Request("http://localhost/api/products/P-100", { method: "DELETE" }),
      productContext()
    )).status,
    503
  );
  assert.equal(invalidActor.calls.length, 0);

  const invalidCode = createProductTransitionRoute();
  assert.equal(
    (await invalidCode.DELETE(
      new Request("http://localhost/api/products/TOO-LONG", { method: "DELETE" }),
      productContext("TOO-LONG")
    )).status,
    400
  );
  assert.equal(invalidCode.calls.length, 0);

  const injectedActor = createProductTransitionRoute();
  assert.equal(
    (await injectedActor.PATCH(
      new Request("http://localhost/api/products/P-100", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          is_deleted: false,
          p_actor_auth_user_id: "browser-controlled",
        }),
      }),
      productContext()
    )).status,
    400
  );
  assert.equal(injectedActor.calls.length, 0);
});

test("Product transition RPC maps missing rows and unexpected database errors generically", async () => {
  const missing = createProductTransitionRoute({ rpcData: false });
  assert.equal(
    (await missing.DELETE(
      new Request("http://localhost/api/products/P-100", { method: "DELETE" }),
      productContext()
    )).status,
    404
  );

  const unexpectedDelete = createProductTransitionRoute({
    rpcError: { code: "P0001", message: "private database detail" },
  });
  const deleteResponse = await unexpectedDelete.DELETE(
    new Request("http://localhost/api/products/P-100", { method: "DELETE" }),
    productContext()
  );
  assert.equal(deleteResponse.status, 503);
  assert.deepEqual(await deleteResponse.json(), {
    error: "Unable to delete this product. Please try again or contact support.",
  });

  const unexpectedRestore = createProductTransitionRoute({
    rpcError: { code: "P0001", message: "private database detail" },
  });
  const restoreResponse = await unexpectedRestore.PATCH(
    new Request("http://localhost/api/products/P-100", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_deleted: false }),
    }),
    productContext()
  );
  assert.equal(restoreResponse.status, 503);
  assert.deepEqual(await restoreResponse.json(), {
    error: "Unable to restore this product. Please try again or contact support.",
  });
});

test("Product soft-delete migration sets audit identity and preserves trigger-driven updates", () => {
  const migration = readFileSync(
    new URL("../../db/migrations/029_product_soft_delete_rpc.sql", import.meta.url),
    "utf8"
  );
  const setAuditIdentity = migration.indexOf(
    "PERFORM pg_catalog.set_config('app.username', actor_email, TRUE)"
  );
  const updateProduct = migration.indexOf("UPDATE public.product AS item");

  assert.ok(setAuditIdentity >= 0);
  assert.ok(updateProduct > setAuditIdentity);
  assert.match(migration, /SET is_deleted = p_is_deleted/);
  assert.match(migration, /REVOKE ALL PRIVILEGES ON FUNCTION[\s\S]*FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION[\s\S]*TO service_role/);
  assert.doesNotMatch(migration, /\bDELETE\s+FROM\s+public\.product\b/i);
});

test("Product soft-delete migration allows active child records", () => {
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
  const productCase = trigger?.[0].match(
    /WHEN 'product' THEN([\s\S]*?)ELSE/
  );

  assert.ok(productCase);
  assert.match(productCase[1], /^\s*NULL;\s*$/);
});
