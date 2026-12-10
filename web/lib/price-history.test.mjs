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

const priceHistoryValidation = loadTypeScript(
  fileURLToPath(new URL("./price-history.ts", import.meta.url)),
  {}
);

const records = [
  {
    effdate: "2026-10-01",
    prodcode: "P-100",
    unitprice: "13.75",
    is_deleted: false,
    stamp: "EDIT test@example.invalid 2026-10-01",
  },
  {
    effdate: "2026-08-15",
    prodcode: "P-100",
    unitprice: "12.90",
    is_deleted: true,
    stamp: "DELETE test@example.invalid 2026-08-20",
  },
];

function createRouteEnvironment({
  role = "Admin",
  rights = [],
  accessStatus = "ok",
  authUserId = "verified-auth-user-id",
  rpcResult = { data: true, error: null },
  productDeleted = false,
} = {}) {
  const calls = [];
  const databaseCalls = [];
  const product = {
    prodcode: "P-100",
    description: "Industrial Widget A",
    unit: "pcs",
    is_deleted: productDeleted,
  };
  const admin = {
    from(table) {
      const call = { table, filters: [], columns: "", order: null };
      databaseCalls.push(call);
      const query = {
        select(columns) {
          call.columns = columns;
          return query;
        },
        eq(column, value) {
          call.filters.push([column, value]);
          return query;
        },
        order(column, options) {
          call.order = [column, options];
          return query;
        },
        maybeSingle() {
          return Promise.resolve({
            data: call.filters.some(([column, value]) =>
              column === "prodcode" && value === product.prodcode
            )
              ? product
              : null,
            error: null,
          });
        },
        then(resolve, reject) {
          const source = table === "pricehist" ? records : [];
          const result = source
            .filter((record) =>
              call.filters.every(([column, value]) => record[column] === value)
            )
            .sort((left, right) => {
              if (!call.order) return 0;
              return call.order[1].ascending
                ? left[call.order[0]].localeCompare(right[call.order[0]])
                : right[call.order[0]].localeCompare(left[call.order[0]]);
            });
          const data = result.map((row) =>
            Object.fromEntries(
              call.columns.split(",").map((column) => [column, row[column]])
            )
          );
          return Promise.resolve({ data, error: null }).then(resolve, reject);
        },
      };
      return query;
    },
    async rpc(name, args) {
      calls.push({ name, args });
      return rpcResult;
    },
  };

  const requireRight = async (_module, action) => {
    if (accessStatus !== "ok") return { status: accessStatus };
    if (
      role === "Admin" ||
      role === "Superadmin" ||
      (action === undefined ? rights.length > 0 : rights.includes(action))
    ) {
      return { status: "ok", role, authUserId, admin };
    }
    return { status: "forbidden" };
  };

  const nextServer = {
    NextResponse: {
      json: (body, init) => Response.json(body, init),
    },
  };
  const commonImports = {
    "next/server": nextServer,
    "@/lib/require-right": { requireRight },
    "@/lib/price-history": priceHistoryValidation,
    "@/lib/price-history-api": loadTypeScript(
      fileURLToPath(new URL("../lib/price-history-api.ts", import.meta.url)),
      {
        "next/server": nextServer,
        "@/lib/require-right": { requireRight },
      }
    ),
  };

  const collection = loadTypeScript(
    fileURLToPath(new URL("../app/api/products/[productId]/price-history/route.ts", import.meta.url)),
    commonImports
  );
  const record = loadTypeScript(
    fileURLToPath(new URL("../app/api/products/[productId]/price-history/[effectiveDate]/route.ts", import.meta.url)),
    commonImports
  );
  return { collection, record, calls, databaseCalls };
}

function productContext(productId = "P-100") {
  return { params: Promise.resolve({ productId }) };
}

function priceContext(productId = "P-100", effectiveDate = "2026-10-01") {
  return { params: Promise.resolve({ productId, effectiveDate }) };
}

function jsonRequest(url, method, body) {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

test("Price History validation requires a real date and positive DECIMAL(10,2) value", () => {
  assert.deepEqual(
    priceHistoryValidation.parsePriceHistoryInput({
      effdate: "2028-02-29",
      unitprice: "00012.5",
    }),
    {
      input: { effdate: "2028-02-29", unitprice: "12.50" },
      fieldErrors: {},
    }
  );
  assert.deepEqual(
    priceHistoryValidation.parsePriceHistoryInput({
      effdate: "2028-02-29",
      unitprice: 12.5,
    }).input,
    { effdate: "2028-02-29", unitprice: "12.50" }
  );
  assert.equal(
    priceHistoryValidation.parsePriceHistoryInput({
      effdate: "2027-02-29",
      unitprice: "12.50",
    }).input,
    null
  );
  assert.equal(
    priceHistoryValidation.parsePriceHistoryInput({
      effdate: "2028-02-29",
      unitprice: "0.001",
    }).input,
    null
  );
  assert.equal(
    priceHistoryValidation.parsePriceHistoryInput({
      effdate: "2028-02-29",
      unitprice: "100000000.00",
    }).input,
    null
  );
  assert.equal(
    priceHistoryValidation.parsePriceHistoryInput({
      effdate: "2028-02-29",
      unitprice: "12.50",
      actor_auth_user_id: "untrusted",
    }).input,
    null
  );
});

test("Price History list filters by is_deleted and returns Stamp in descending date order", async () => {
  const { collection, databaseCalls } = createRouteEnvironment();
  const activeResponse = await collection.GET(
    new Request("http://localhost/api/products/P-100/price-history?status=active"),
    productContext()
  );
  const active = await activeResponse.json();
  assert.equal(activeResponse.status, 200);
  assert.equal(active.product.product_id, "P-100");
  assert.deepEqual(active.records.map((record) => record.effdate), ["2026-10-01"]);
  assert.equal(active.records[0].stamp, records[0].stamp);
  assert.deepEqual(databaseCalls[1].order, ["effdate", { ascending: false }]);

  const inactiveResponse = await collection.GET(
    new Request("http://localhost/api/products/P-100/price-history?status=inactive"),
    productContext()
  );
  const inactive = await inactiveResponse.json();
  assert.equal(inactiveResponse.status, 200);
  assert.deepEqual(inactive.records.map((record) => record.effdate), ["2026-08-15"]);

  const allResponse = await collection.GET(
    new Request("http://localhost/api/products/P-100/price-history?status=all"),
    productContext()
  );
  const all = await allResponse.json();
  assert.equal(allResponse.status, 200);
  assert.deepEqual(all.records.map((record) => record.effdate), [
    "2026-10-01",
    "2026-08-15",
  ]);
});

test("Price History list omits Stamp from ordinary User queries and responses", async () => {
  const { collection, databaseCalls } = createRouteEnvironment({
    role: "User",
    rights: ["VIEW_PRODUCT"],
  });
  const response = await collection.GET(
    new Request("http://localhost/api/products/P-100/price-history?status=active"),
    productContext()
  );
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(result.records, [{
    effdate: "2026-10-01",
    unitprice: "13.75",
    is_deleted: false,
  }]);
  assert.equal(JSON.stringify(result).includes("stamp"), false);
  assert.equal(
    databaseCalls[1].columns,
    "effdate,prodcode,unitprice,is_deleted"
  );
});

test("Add validates input and invokes the audited RPC with the session actor", async () => {
  const environment = createRouteEnvironment({ role: "User", rights: ["ADD_PRICE"] });
  const invalidResponse = await environment.collection.POST(
    jsonRequest("http://localhost/api/products/P-100/price-history", "POST", {
      effdate: "2026-02-30",
      unitprice: "0",
    }),
    productContext()
  );
  assert.equal(invalidResponse.status, 400);
  assert.equal(environment.calls.length, 0);

  const response = await environment.collection.POST(
    jsonRequest("http://localhost/api/products/P-100/price-history", "POST", {
      effdate: "2026-12-01",
      unitprice: "15.00",
    }),
    productContext()
  );
  assert.equal(response.status, 201);
  assert.deepEqual(environment.calls[0], {
    name: "manage_price_history",
    args: {
      p_action: "ADD",
      p_prodcode: "P-100",
      p_old_effdate: null,
      p_new_effdate: "2026-12-01",
      p_unitprice: "15.00",
      p_actor_auth_user_id: "verified-auth-user-id",
    },
  });
});

test("Add maps duplicate primary-key errors to a safe conflict response", async () => {
  const environment = createRouteEnvironment({
    role: "User",
    rights: ["ADD_PRICE"],
    rpcResult: {
      data: null,
      error: { code: "23505", message: "private database detail" },
    },
  });
  const response = await environment.collection.POST(
    jsonRequest("http://localhost/api/products/P-100/price-history", "POST", {
      effdate: "2026-10-01",
      unitprice: "15.00",
    }),
    productContext()
  );
  const body = await response.json();
  assert.equal(response.status, 409);
  assert.match(body.error, /already exists/);
  assert.doesNotMatch(JSON.stringify(body), /private database detail/);
});

test("Edit sends old and new dates in one RPC and reports duplicate-date conflicts", async () => {
  const environment = createRouteEnvironment({
    role: "User",
    rights: ["EDIT_PRICE"],
    rpcResult: {
      data: null,
      error: { code: "23505", message: "duplicate key" },
    },
  });
  const response = await environment.record.PUT(
    jsonRequest(
      "http://localhost/api/products/P-100/price-history/2026-10-01",
      "PUT",
      { effdate: "2026-11-01", unitprice: "14.25" }
    ),
    priceContext()
  );
  assert.equal(response.status, 409);
  assert.equal(environment.calls.length, 1);
  assert.deepEqual(environment.calls[0].args, {
    p_action: "EDIT",
    p_prodcode: "P-100",
    p_old_effdate: "2026-10-01",
    p_new_effdate: "2026-11-01",
    p_unitprice: "14.25",
    p_actor_auth_user_id: "verified-auth-user-id",
  });
});

test("Price History edit can change Unit Price without changing its date", async () => {
  const environment = createRouteEnvironment({ role: "User", rights: ["EDIT_PRICE"] });
  const response = await environment.record.PUT(
    jsonRequest(
      "http://localhost/api/products/P-100/price-history/2026-10-01",
      "PUT",
      { effdate: "2026-10-01", unitprice: "14.25" }
    ),
    priceContext()
  );
  assert.equal(response.status, 200);
  assert.equal(environment.calls[0].args.p_old_effdate, "2026-10-01");
  assert.equal(environment.calls[0].args.p_new_effdate, "2026-10-01");
  assert.equal(environment.calls[0].args.p_unitprice, "14.25");
});

test("Admin and Superadmin retain implicit Price History Add, Edit, and Delete access", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const add = createRouteEnvironment({ role });
    const addResponse = await add.collection.POST(
      jsonRequest("http://localhost/api/products/P-100/price-history", "POST", {
        effdate: "2026-12-01",
        unitprice: "15.00",
      }),
      productContext()
    );
    assert.equal(addResponse.status, 201);
    assert.equal(add.calls[0].args.p_action, "ADD");

    const edit = createRouteEnvironment({ role });
    const editResponse = await edit.record.PUT(
      jsonRequest(
        "http://localhost/api/products/P-100/price-history/2026-10-01",
        "PUT",
        { effdate: "2026-11-01", unitprice: "14.25" }
      ),
      priceContext()
    );
    assert.equal(editResponse.status, 200);
    assert.equal(edit.calls[0].args.p_action, "EDIT");

    const remove = createRouteEnvironment({ role });
    const deleteResponse = await remove.record.DELETE(
      new Request(
        "http://localhost/api/products/P-100/price-history/2026-10-01",
        { method: "DELETE" }
      ),
      priceContext()
    );
    assert.equal(deleteResponse.status, 200);
    assert.equal(remove.calls[0].args.p_action, "DELETE");
  }
});

test("User with PRICE_DELETE can soft-delete, but a User without it cannot", async () => {
  const allowed = createRouteEnvironment({ role: "User", rights: ["DELETE_PRICE"] });
  const deleteResponse = await allowed.record.DELETE(
    new Request("http://localhost/api/products/P-100/price-history/2026-10-01", {
      method: "DELETE",
    }),
    priceContext()
  );
  assert.equal(deleteResponse.status, 200);
  assert.equal(allowed.calls[0].args.p_action, "DELETE");
  assert.equal(allowed.calls[0].args.p_unitprice, null);

  const denied = createRouteEnvironment({ role: "User" });
  const deniedResponse = await denied.record.DELETE(
    new Request("http://localhost/api/products/P-100/price-history/2026-10-01", {
      method: "DELETE",
    }),
    priceContext()
  );
  assert.equal(deniedResponse.status, 403);
  assert.equal(denied.calls.length, 0);
});

test("User without PRICE_ADD or PRICE_EDIT cannot bypass those permissions through the API", async () => {
  const environment = createRouteEnvironment({
    role: "User",
    rights: ["DELETE_PRICE"],
  });
  const addResponse = await environment.collection.POST(
    jsonRequest("http://localhost/api/products/P-100/price-history", "POST", {
      effdate: "2026-12-01",
      unitprice: "15.00",
    }),
    productContext()
  );
  const editResponse = await environment.record.PUT(
    jsonRequest(
      "http://localhost/api/products/P-100/price-history/2026-10-01",
      "PUT",
      { effdate: "2026-10-01", unitprice: "14.00" }
    ),
    priceContext()
  );
  assert.equal(addResponse.status, 403);
  assert.equal(editResponse.status, 403);
  assert.equal(environment.calls.length, 0);
});

test("User cannot restore through the endpoint even with PRICE_DELETE", async () => {
  const environment = createRouteEnvironment({ role: "User", rights: ["DELETE_PRICE"] });
  const response = await environment.record.PATCH(
    jsonRequest(
      "http://localhost/api/products/P-100/price-history/2026-10-01",
      "PATCH",
      { is_deleted: false }
    ),
    priceContext()
  );
  assert.equal(response.status, 403);
  assert.equal(environment.calls.length, 0);
});

test("Admin and Superadmin can restore and actor identity is never read from the body", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const environment = createRouteEnvironment({ role });
    const response = await environment.record.PATCH(
      jsonRequest(
        "http://localhost/api/products/P-100/price-history/2026-10-01",
        "PATCH",
        { is_deleted: false }
      ),
      priceContext()
    );
    assert.equal(response.status, 200);
    assert.equal(environment.calls[0].args.p_action, "RESTORE");
    assert.equal(
      environment.calls[0].args.p_actor_auth_user_id,
      "verified-auth-user-id"
    );
  }
});

test("Restore validates its body and rejects unauthenticated direct endpoint requests", async () => {
  const admin = createRouteEnvironment({ role: "Admin" });
  const badBody = await admin.record.PATCH(
    jsonRequest(
      "http://localhost/api/products/P-100/price-history/2026-10-01",
      "PATCH",
      { is_deleted: false, actor_auth_user_id: "untrusted" }
    ),
    priceContext()
  );
  assert.equal(badBody.status, 400);
  assert.equal(admin.calls.length, 0);

  const unauthenticated = createRouteEnvironment({ accessStatus: "unauthenticated" });
  const denied = await unauthenticated.record.PATCH(
    jsonRequest(
      "http://localhost/api/products/P-100/price-history/2026-10-01",
      "PATCH",
      { is_deleted: false }
    ),
    priceContext()
  );
  assert.equal(denied.status, 401);
  assert.equal(unauthenticated.calls.length, 0);
});

test("RPC unexpected errors are generic and do not expose database details", async () => {
  const environment = createRouteEnvironment({
    role: "User",
    rights: ["DELETE_PRICE"],
    rpcResult: {
      data: null,
      error: { code: "P0001", message: "sensitive function output" },
    },
  });
  const response = await environment.record.DELETE(
    new Request("http://localhost/api/products/P-100/price-history/2026-10-01", {
      method: "DELETE",
    }),
    priceContext()
  );
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.doesNotMatch(JSON.stringify(body), /sensitive function output/);
});

test("Price History RPC migration preserves trigger actor, soft-delete, restore, and atomic date update", () => {
  const migration = readFileSync(
    fileURLToPath(new URL("../../db/migrations/033_product_price_history_crud.sql", import.meta.url)),
    "utf8"
  );
  assert.match(migration, /set_config\('app\.username', actor_email, TRUE\)/);
  assert.match(migration, /SET effdate = p_new_effdate,\s*unitprice = p_unitprice/);
  assert.match(migration, /SET is_deleted = TRUE/);
  assert.match(migration, /SET is_deleted = FALSE/);
  assert.doesNotMatch(migration, /salesdetail/i);
  assert.doesNotMatch(migration, /DELETE\s+FROM\s+public\.pricehist/i);
  assert.doesNotMatch(migration, /TRUNCATE\s+(?:TABLE\s+)?public\.pricehist/i);
  assert.match(migration, /actor_role NOT IN \('Admin', 'Superadmin'\)/);
  assert.match(migration, /GRANT EXECUTE ON FUNCTION public\.manage_price_history[\s\S]*?TO service_role/);
  assert.match(migration, /REVOKE ALL PRIVILEGES ON FUNCTION public\.manage_price_history[\s\S]*?FROM PUBLIC, anon, authenticated, service_role/);
});

function renderPriceHistoryWithRights(
  rights,
  canRestorePrice = false,
  role = "User"
) {
  const states = [
    "all",
    records,
    false,
    "",
    null,
    {},
    "",
    false,
    null,
    0,
  ];
  let stateIndex = 0;
  const component = loadTypeScript(
    fileURLToPath(new URL("../components/price-history.tsx", import.meta.url)),
    {
      react: {
        useEffect() {},
        useState() {
          return [states[stateIndex++], () => {}];
        },
      },
      "react/jsx-runtime": require("react/jsx-runtime"),
      "@/lib/product-list": {
        formatProductPrice: (price) => `$${Number(price).toFixed(2)}`,
      },
    }
  );
  return ReactDOMServer.renderToStaticMarkup(
    component.PriceHistory({
      product: {
        product_id: "P-100",
        product_name: "Industrial Widget A",
        unit: "pcs",
        unit_price: "13.75",
      },
      role,
      canAddPrice: rights.includes("PRICE_ADD"),
      canEditPrice: rights.includes("PRICE_EDIT"),
      canDeletePrice: rights.includes("PRICE_DELETE"),
      canRestorePrice,
      onClose() {},
      onChanged() {},
    })
  );
}

function getButtonAccessibleNames(html) {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/gi)].map(
    ([, attributes, contents]) => {
      const ariaLabel = attributes.match(/\baria-label="([^"]*)"/i)?.[1];
      if (ariaLabel) return ariaLabel;

      return contents
        .replace(
          /<([a-z][\w-]*)\b(?=[^>]*\baria-hidden="true")[^>]*>[\s\S]*?<\/\1>/gi,
          ""
        )
        .replace(/<[^>]*>/g, "")
        .replace(/\s+/g, " ")
        .trim();
    }
  );
}

test("Price History Add, Edit, and Delete controls are independently permission-gated", () => {
  const controls = [
    { right: "PRICE_ADD", label: "Add Price" },
    { right: "PRICE_EDIT", label: "Edit" },
    { right: "PRICE_DELETE", label: "Delete" },
  ];

  for (const grant of [null, ...controls.map((control) => control.right)]) {
    const html = renderPriceHistoryWithRights(grant ? [grant] : []);
    const buttonNames = getButtonAccessibleNames(html);
    for (const control of controls) {
      assert.equal(
        buttonNames.includes(control.label),
        grant === control.right,
        `${grant ?? "no right"} should ${grant === control.right ? "" : "not "}show ${control.label}`
      );
    }
    assert.ok(
      !buttonNames.includes("Restore"),
      `${grant ?? "no right"} must not show Restore`
    );
  }

  for (const role of ["Admin", "Superadmin"]) {
    const html = renderPriceHistoryWithRights(
      controls.map((control) => control.right),
      true,
      role
    );
    const buttonNames = getButtonAccessibleNames(html);
    for (const control of controls) {
      assert.ok(buttonNames.includes(control.label), `${role} should show ${control.label}`);
    }
    assert.ok(buttonNames.includes("Restore"), `${role} should show Restore`);
  }
});

test("Price History Stamp column is shown only to Admin and Superadmin", () => {
  const adminRecords = records.map((record) => ({
    effdate: record.effdate,
    unitprice: record.unitprice,
    is_deleted: record.is_deleted,
    stamp: record.stamp,
  }));
  const states = [
    "all",
    adminRecords,
    false,
    "",
    null,
    {},
    "",
    false,
    null,
    0,
  ];
  let stateIndex = 0;
  const component = loadTypeScript(
    fileURLToPath(new URL("../components/price-history.tsx", import.meta.url)),
    {
      react: {
        useEffect() {},
        useState() {
          return [states[stateIndex++], () => {}];
        },
      },
      "react/jsx-runtime": require("react/jsx-runtime"),
      "@/lib/product-list": {
        formatProductPrice: (price) => `$${Number(price).toFixed(2)}`,
      },
    }
  );
  const render = (role, data = states[1]) => {
    stateIndex = 0;
    states[1] = data;
    return ReactDOMServer.renderToStaticMarkup(component.PriceHistory({
      product: {
        product_id: "P-100",
        product_name: "Industrial Widget A",
        unit: "pcs",
        unit_price: "13.75",
      },
      role,
      canAddPrice: true,
      canEditPrice: true,
      canDeletePrice: true,
      canRestorePrice: true,
      onClose() {},
      onChanged() {},
    }));
  };
  const html = render("Admin");
  for (const column of [
    "Effective Date",
    "Unit Price",
    "Status",
    "Actions",
  ]) {
    assert.match(html, new RegExp(`<th[^>]*>${column}</th>`));
  }
  assert.match(html, /<th[^>]*>Stamp<\/th>/);
  assert.doesNotMatch(html, /Last updated/);
  assert.match(html, /Active/);
  assert.match(html, /Inactive/);
  assert.match(html, /Restore/);
  assert.match(html, /Industrial Widget A/);
  assert.match(html, /Current Price: \$13\.75/);

  const userHtml = render("User", records.map(({ effdate, unitprice, is_deleted }) => ({
    effdate,
    unitprice,
    is_deleted,
  })));
  assert.doesNotMatch(userHtml, /Stamp|EDIT test@example\.invalid|DELETE test@example\.invalid/);
  assert.doesNotMatch(userHtml, /<th[^>]*>Stamp<\/th>/);
  for (const role of ["Admin", "Superadmin"]) {
    const adminHtml = render(role, adminRecords);
    assert.match(adminHtml, /<th[^>]*>Stamp<\/th>/);
    assert.match(adminHtml, /EDIT test@example\.invalid/);
  }
});
