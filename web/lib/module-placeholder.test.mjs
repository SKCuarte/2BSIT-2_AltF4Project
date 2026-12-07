import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import * as dashboardPolicy from "./dashboard-policy.mjs";

const require = createRequire(import.meta.url);
const React = require("react");

function renderModulePage(access, slug = "sales") {
  const imports = {
    "next/link": {
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
    "next/navigation": {
      notFound() {
        throw new Error("NOT_FOUND");
      },
      redirect(path) {
        throw new Error(`REDIRECT:${path}`);
      },
    },
    "next/server": { connection: async () => {} },
    "@/components/dashboard-sidebar": {
      DashboardSidebar: () => React.createElement("aside", null, "Dashboard navigation"),
    },
    "@/components/customer-list": {
      CustomerList: ({ role }) => React.createElement("section", null, `Customer list for ${role}`),
    },
    "@/components/product-list": {
      ProductList: ({ role }) => React.createElement("section", null, `Product list for ${role}`),
    },
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
    "@/lib/require-right": { getDashboardAccess: async () => access },
  };
  const loaded = { exports: {} };
  const moduleUrl = new URL("../app/dashboard/[module]/page.tsx", import.meta.url);
  const source = require("node:fs").readFileSync(moduleUrl, "utf8");
  const ts = require("typescript");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: moduleUrl.pathname,
  }).outputText;
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports.default({ params: Promise.resolve({ module: slug }) });
}

test("module placeholder displays only this user's dynamically assigned permission labels", async () => {
  const page = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue: [
      { id: "1", module: "SALES", action: "DELETE_SALE_DETAIL", label: "Delete Sale Detail" },
      { id: "2", module: "SALES", action: "VIEW_SALE_DETAIL", label: "View Sale Details" },
      { id: "3", module: "SALES", action: "ADD_SALE", label: "Add Sale" },
    ],
    grants: [
      { id: "1", module: "SALES", action: "DELETE_SALE_DETAIL", label: "Delete Sale Detail" },
      { id: "2", module: "SALES", action: "VIEW_SALE_DETAIL", label: "View Sale Details" },
    ],
  });
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /Sales transactions and sales detail operations\./);
  assert.match(html, /Your assigned permissions/);
  assert.match(html, /Delete Sale Detail/);
  assert.match(html, /View Sale Details/);
  assert.doesNotMatch(html, /Add Sale/);
  assert.match(html, /These are permission assignments, not available actions\./);
  assert.match(html, /Module operations and reports are not implemented yet\./);
  assert.match(html, /href="\/dashboard"/);
  assert.match(html, /Return to Dashboard/);
});

test("module placeholder redirects users with no assignment for that module", async () => {
  await assert.rejects(
    () => renderModulePage({
      status: "ok",
      role: "User",
      catalogue: [
        { id: "1", module: "CUSTOMER", action: "ADD", label: "Add Customer" },
      ],
      grants: [],
    }),
    /REDIRECT:\/no-access/
  );
});

test("module placeholder follows the existing implicit Admin catalogue rights", async () => {
  const page = await renderModulePage({
    status: "ok",
    role: "Admin",
    catalogue: [
      { id: "1", module: "SALES", action: "ADD_SALE", label: "Add Sale" },
      { id: "2", module: "SALES", action: "DELETE_SALE", label: "Delete Sale" },
    ],
    grants: [],
  });
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /Your effective permissions/);
  assert.match(html, /Add Sale/);
  assert.match(html, /Delete Sale/);
});

test("Product module renders the Product list for an assigned user", async () => {
  const page = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue: [
      { id: "1", module: "PRODUCT", action: "EDIT", label: "Edit Product" },
    ],
    grants: [
      { id: "1", module: "PRODUCT", action: "EDIT", label: "Edit Product" },
    ],
  }, "products");
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /Product list for User/);
  assert.doesNotMatch(html, /Module operations and reports are not implemented yet\./);
});

test("unauthenticated module access redirects to sign in", async () => {
  await assert.rejects(
    () => renderModulePage({ status: "unauthenticated" }),
    /REDIRECT:\/login/
  );
});
