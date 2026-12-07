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

function createProductRoute({ role = "Admin", accessStatus = "ok" } = {}) {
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
            const matches = priceHistory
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
      "@/lib/product-list": productList,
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

test("Product API returns sorted status-filtered rows and latest applicable prices", async () => {
  const { GET, calls, historyCalls } = createProductRoute();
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
  assert.equal(historyCalls[0].targetDate, new Date().toISOString().slice(0, 10));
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

test("Product Management shows authorized Add/Edit controls and keeps Prices/Delete disabled", () => {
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
    }
  );
  const html = ReactDOMServer.renderToStaticMarkup(
    component.ProductList({
      role: "Admin",
      canAddProduct: true,
      canEditProduct: true,
    })
  );

  assert.match(html, /Product Management/);
  assert.match(html, /Add Product/);
  assert.match(html, /Current Price/);
  assert.match(html, /<th[^>]*>Actions<\/th>/);
  assert.match(html, /<td>\$20\.00<\/td>/);
  assert.match(html, /<td>\$50\.00<\/td>/);
  assert.match(html, /<button[^>]*>[\s\S]*Add Product[\s\S]*<\/button>/);
  assert.match(html, /<button[^>]*>Edit<\/button>/);
  for (const label of ["Prices", "Delete"]) {
    assert.match(html, new RegExp(`<button[^>]*disabled=\"\"[^>]*>${label}<\\/button>`));
  }
  assert.equal((html.match(/<button[^>]*disabled=\"\"/g) ?? []).length, 4);
});

function createProductMutationRoute({ role = "Admin", accessStatus = "ok" } = {}) {
  const calls = [];
  const existing = { data: null, error: null };
  let savedRow = {
    prodcode: "P-100",
    description: "Packing Tape",
    unit: "pkg",
    is_deleted: false,
    status: "Active",
    stamp: "CREATED test",
  };

  const admin = {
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
          accessStatus === "ok"
            ? { status: "ok", role, admin, requestedModule: module, requestedAction: action }
            : { status: accessStatus },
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
  assert.ok(created.calls.some((call) => call.operation === "insert"));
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
  const updateCall = edited.calls.find((call) => call.operation === "update");
  assert.deepEqual(updateCall.payload, {
    description: "Clear Packing Tape",
    unit: "pc",
  });
  assert.ok(updateCall.filters.some(([column, value]) =>
    column === "prodcode" && value === "P-100"
  ));
  assert.equal(edited.calls.some((call) => call.table === "pricehist"), false);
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
