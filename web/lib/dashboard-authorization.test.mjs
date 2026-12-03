import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { NextRequest, NextResponse } from "next/server.js";
import * as authPolicy from "./auth-policy.mjs";
import * as dashboardAccess from "./dashboard-access.mjs";
import * as dashboardPolicy from "./dashboard-policy.mjs";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);

function loadRoute(relativePath, imports) {
  const filename = fileURLToPath(new URL(relativePath, root));
  const source = readFileSync(filename, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loadedModule = { exports: {} };
  const localRequire = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    return require(name);
  };
  new Function("require", "module", "exports", js)(localRequire, loadedModule, loadedModule.exports);
  return loadedModule.exports;
}

function fixture(options = {}) {
  const {
    role = "User",
    signedIn = true,
    status = "Active",
    approval = "Approved",
    blocked = false,
    mustChangePassword = false,
    authUserId = "auth-id",
    moduleActive = true,
    grantStatus = "Active",
    hasGrant = true,
    moduleCode = "CUSTOMER",
    grantedActions = ["ADD"],
    statusColumnMissing = false,
  } = options;
  const actionCatalogue = {
    CUSTOMER: ["ADD", "EDIT", "DELETE"],
    PRODUCT: ["ADD", "EDIT", "DELETE", "ADD_PRICE", "EDIT_PRICE", "DELETE_PRICE"],
    HR: [
      "ADD_JOB", "EDIT_JOB", "DELETE_JOB",
      "ADD_DEPARTMENT", "EDIT_DEPARTMENT", "DELETE_DEPARTMENT",
      "ADD_EMPLOYEE", "EDIT_EMPLOYEE", "DELETE_EMPLOYEE",
      "VIEW_JOB_HISTORY", "ADD_JOB_HISTORY", "EDIT_JOB_HISTORY", "DELETE_JOB_HISTORY",
    ],
    SALES: [
      "ADD_SALE", "EDIT_SALE", "DELETE_SALE", "VIEW_SALE_DETAIL",
      "ADD_SALE_DETAIL", "EDIT_SALE_DETAIL", "DELETE_SALE_DETAIL",
    ],
    REPORTS: [
      "TOP_CUSTOMERS", "PRODUCT_MASTER_LIST", "TOP_PRODUCTS",
      "ACTIVE_EMPLOYEES", "ALL_EMPLOYEES", "EMPLOYEE_JOB_HISTORY", "TOP_SALES",
    ],
  };
  const rights = actionCatalogue[moduleCode].map((action, index) => ({
    id: index + 1,
    module_id: 1,
    action,
    status: "Active",
  }));
  const assignedRights = grantedActions
    .map((action) => rights.find((right) => right.action === action)?.id)
    .filter((id) => id !== undefined);
  const account = {
    id: 7,
    auth_user_id: "auth-id",
    role_id: 1,
    status,
    is_blocked: blocked,
    approval_status: approval,
  };
  const data = {
    app_user: [account],
    role: [{ id: 1, name: role, status: "Active" }],
    module: [{ id: 1, code: moduleCode, status: moduleActive ? "Active" : "Inactive" }],
    rights,
    user_permission: hasGrant
      ? assignedRights.map((right_id) => ({ user_id: 7, right_id, status: grantStatus }))
      : [],
  };
  const admin = {
    from(table) {
      if (!data[table]) throw new Error(`Unexpected table: ${table}`);
      const filters = [];
      let columns;
      const missingStatus = () => table === "app_user" && statusColumnMissing &&
        columns.split(",").map((column) => column.trim()).includes("status");
      const result = () => {
        if (missingStatus()) return { data: null, error: { code: "42703" } };
        const rows = data[table].filter((row) =>
          filters.every(([key, value]) => row[key] === value)
        );
        return {
          data: table === "app_user"
            ? rows.map((row) => Object.fromEntries(columns.split(",").map((column) => {
              const name = column.trim();
              return [name, row[name]];
            })))
            : rows,
          error: null,
          count: rows.length,
        };
      };
      const query = {
        select(value) { columns = value; return query; },
        limit() { return Promise.resolve({ error: missingStatus() ? { code: "42703" } : null }); },
        eq(key, value) { filters.push([key, value]); return query; },
        maybeSingle() {
          const value = result();
          return Promise.resolve({ ...value, data: value.data?.[0] ?? null });
        },
        then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); },
      };
      return query;
    },
  };
  const user = signedIn ? { id: authUserId, app_metadata: { must_change_password: mustChangePassword } } : null;
  const imports = {
    "server-only": {},
    "next/server": { NextRequest, NextResponse },
    "next/headers": { cookies: async () => ({ getAll: () => [], get: () => undefined, set() {} }) },
    "@supabase/ssr": {
      createServerClient: () => ({
        auth: {
          getUser: async () => ({ data: { user }, error: null }),
          signOut: async () => ({ error: null }),
        },
      }),
    },
    "@/lib/supabase-admin": {
      getSupabaseServerConfig: () => ({ url: "http://localhost", anonKey: "test" }),
      createSupabaseAdminClient: () => admin,
    },
    "@/lib/auth-policy.mjs": authPolicy,
    "@/lib/dashboard-access.mjs": dashboardAccess,
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
  };
  return { imports, data };
}

function request(path, method = "GET") {
  return new NextRequest(`http://localhost${path}`, { method });
}

test("module API namespace proxy applies module and action-level preflight", async (t) => {
  const cases = [
    ["unauthenticated", { signedIn: false }, "/api/customers", "GET", 401],
    ["User without grant", { hasGrant: false }, "/api/customers", "GET", 403],
    ["User with active CUSTOMER_ADD grant", {}, "/api/customers", "GET", 200],
    ["User with inactive grant", { grantStatus: "Inactive" }, "/api/customers", "GET", 403],
    ["Admin without explicit grant", { role: "Admin", hasGrant: false }, "/api/customers", "GET", 403],
    ["Admin with explicit grant", { role: "Admin" }, "/api/customers", "GET", 200],
    ["Superadmin", { role: "Superadmin", hasGrant: false }, "/api/customers", "GET", 200],
    ["inactive account", { status: "Inactive" }, "/api/customers", "GET", 401],
    ["pending account", { approval: "Pending" }, "/api/customers", "GET", 403],
    ["rejected account", { approval: "Rejected" }, "/api/customers", "GET", 401],
    ["blocked account", { blocked: true }, "/api/customers", "GET", 401],
    ["profile belongs to another Auth user", { authUserId: "other-auth-id" }, "/api/customers", "GET", 401],
    ["password change required", { mustChangePassword: true }, "/api/customers", "GET", 403],
    ["inactive module", { role: "Superadmin", moduleActive: false }, "/api/customers", "GET", 403],
    ["customer item read requires module grant", {}, "/api/customers/1", "GET", 200],
    ["unmapped nested API", {}, "/api/customers/1/unknown", "GET", 403],
    ["customer add denied without ADD", { grantedActions: ["EDIT"] }, "/api/customers", "POST", 403],
    ["customer add action is allowed", {}, "/api/customers", "POST", 200],
    ["customer edit action is denied without EDIT", {}, "/api/customers/1", "PATCH", 403],
    ["customer edit action is allowed with EDIT", { grantedActions: ["EDIT"] }, "/api/customers/1", "PATCH", 200],
    ["customer delete action is denied without DELETE", {}, "/api/customers/1", "DELETE", 403],
    ["customer delete action is allowed with DELETE", { grantedActions: ["DELETE"] }, "/api/customers/1", "DELETE", 200],
    ["price creation requires ADD_PRICE", { moduleCode: "PRODUCT", grantedActions: ["ADD_PRICE"] }, "/api/products/1/prices", "POST", 200],
    ["job history requires its view action", { moduleCode: "HR", grantedActions: ["VIEW_JOB_HISTORY"] }, "/api/human-resources/employees/1/job-history", "GET", 200],
    ["reports require the exact report action", { moduleCode: "REPORTS", grantedActions: ["TOP_PRODUCTS"] }, "/api/reports/top-customers", "GET", 403],
    ["matching report action is allowed", { moduleCode: "REPORTS", grantedActions: ["TOP_CUSTOMERS"] }, "/api/reports/top-customers", "GET", 200],
  ];
  for (const [label, options, path, method, expected] of cases) {
    await t.test(label, async () => {
      const { imports } = fixture(options);
      const { proxy } = loadRoute("proxy.ts", imports);
      const response = await proxy(request(path, method));
      assert.equal(response.status, expected);
      if (expected === 200) assert.equal(response.headers.get("x-middleware-next"), "1");
    });
  }
});

test("module landing-page proxy uses module-level grants, not action rights", async () => {
  for (const [options, expected, location] of [
    [{ hasGrant: false }, 307, "/no-access"],
    [{}, 200, null],
    [{ role: "Admin", hasGrant: false }, 307, "/no-access"],
    [{ role: "Admin" }, 200, null],
  ]) {
    const { imports } = fixture(options);
    const { proxy } = loadRoute("proxy.ts", imports);
    const response = await proxy(request("/dashboard/customers"));
    assert.equal(response.status, expected);
    if (location) assert.equal(new URL(response.headers.get("location")).pathname, location);
  }
});

test("the next protected API request is denied after a grant is revoked", async () => {
  const { imports, data } = fixture();
  const { proxy } = loadRoute("proxy.ts", imports);

  const firstResponse = await proxy(request("/api/customers"));
  assert.equal(firstResponse.status, 200);

  data.user_permission[0].status = "Inactive";

  const nextResponse = await proxy(request("/api/customers"));
  assert.equal(nextResponse.status, 403);
});

test("missing status schema fails closed for the dashboard proxy", async () => {
  const { imports } = fixture({ statusColumnMissing: true });
  const { proxy } = loadRoute("proxy.ts", imports);
  assert.equal((await proxy(request("/api/customers"))).status, 503);
});

test("user management page rejects regular Users in the proxy", async () => {
  for (const [role, status] of [["User", 307], ["Admin", 200], ["Superadmin", 200]]) {
    const { imports } = fixture({ role });
    const { proxy } = loadRoute("proxy.ts", imports);
    const response = await proxy(request("/dashboard/users"));
    assert.equal(response.status, status);
    if (role === "User") assert.equal(new URL(response.headers.get("location")).pathname, "/no-access");
  }
});

test("system settings require Superadmin in the proxy", async () => {
  for (const [role, status] of [["Admin", 307], ["Superadmin", 200]]) {
    const { imports } = fixture({ role, hasGrant: false });
    const { proxy } = loadRoute("proxy.ts", imports);
    const response = await proxy(request("/dashboard/system-settings"));
    assert.equal(response.status, status);
    if (role === "Admin") {
      assert.equal(new URL(response.headers.get("location")).pathname, "/no-access");
    }
  }
});

test("dashboard navigation links match the server-side role and grant policy", () => {
  const Link = () => null;
  const { DashboardSidebar } = loadRoute("components/dashboard-sidebar.tsx", {
    "next/link": Link,
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
  });
  const catalogue = dashboardPolicy.MODULES.map((module) => ({
    module: module.code,
    action: "ADD",
  }));
  const linksFor = (role) => {
    const tree = DashboardSidebar({
      access: {
        role,
        catalogue,
        grants: [{ module: "CUSTOMER", action: "ADD" }],
      },
      active: "/dashboard",
    });
    const findNavigation = (node) => {
      if (Array.isArray(node)) {
        for (const child of node) {
          const navigation = findNavigation(child);
          if (navigation) return navigation;
        }
        return null;
      }
      if (!node || typeof node !== "object") return null;
      if (node.props?.["aria-label"] === "Main navigation") return node;
      return findNavigation(node.props?.children);
    };
    const hrefs = [];
    const visit = (node) => {
      if (Array.isArray(node)) {
        node.forEach(visit);
      } else if (node && typeof node === "object") {
        if (typeof node.props?.href === "string") hrefs.push(node.props.href);
        visit(node.props?.children);
      }
    };
    visit(findNavigation(tree));
    return hrefs;
  };

  assert.deepEqual(linksFor("User"), ["/dashboard", "/dashboard/customers"]);
  assert.deepEqual(linksFor("Admin"), [
    "/dashboard",
    "/dashboard/customers",
    "/dashboard/users",
  ]);
  assert.deepEqual(linksFor("Superadmin"), [
    "/dashboard",
    ...dashboardPolicy.MODULES.map((module) => `/dashboard/${module.slug}`),
    "/dashboard/users",
    "/dashboard/system-settings",
  ]);
});
