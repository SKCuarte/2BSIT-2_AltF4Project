import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { NextRequest, NextResponse } from "next/server.js";
import { renderToStaticMarkup } from "react-dom/server";
import * as authPolicy from "./auth-policy.mjs";
import * as approvalNotifications from "./approval-notifications.mjs";
import {
  deriveApprovalSetupToken,
  hashApprovalSetupToken,
} from "./approval-notifications.mjs";
import * as passwordReservation from "./password-setup-reservation.mjs";
import * as dashboardAccess from "./dashboard-access.mjs";
import * as dashboardPolicy from "./dashboard-policy.mjs";
import * as roleLookup from "./role-lookup.mjs";
import * as provisioning from "./admin-provisioning.mjs";
import * as rightsPolicy from "./rights-management-policy.mjs";
import * as rightsWrite from "./rights-management-write.mjs";
import * as rightsRead from "./rights-management.mjs";
import * as rightsSelection from "./rights-selection.mjs";
import * as userManagement from "./user-management.mjs";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);

function loadRoute(relativePath, imports, fetchImpl = globalThis.fetch) {
  const filename = fileURLToPath(new URL(relativePath, root));
  const source = readFileSync(filename, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const loadedModule = { exports: {} };
  const localRequire = (name) => {
    if (Object.hasOwn(imports, name)) return imports[name];
    return require(name);
  };
  new Function("require", "module", "exports", "fetch", js)(localRequire, loadedModule, loadedModule.exports, fetchImpl);
  return loadedModule.exports;
}

function fixture(options = {}) {
  const {
    role = "User", signedIn = true, status = "Active", approval = "Approved",
    blocked = false, mustChangePassword = false, moduleActive = true,
    grantStatus = "Active", hasGrant = true, statusColumnMissing = false,
    grantActions = ["ADD"], includeProduct = false, includeDepartment = false,
    includeHR = false, includeSales = false,
    moduleGrants = [],
  } = options;
  const calls = [];
  const account = { id: 7, role_id: 1, status, is_blocked: blocked, approval_status: approval };
  const data = {
    app_user: [account],
    role: [{ id: 1, name: role, status: "Active" }],
    module: [
      { id: 1, code: "CUSTOMER", status: moduleActive ? "Active" : "Inactive" },
      ...(includeProduct ? [{ id: 2, code: "PRODUCT", status: "Active" }] : []),
      ...(includeDepartment ? [{ id: 3, code: "DEPARTMENT", status: "Active" }] : []),
      ...(includeHR ? [{ id: 4, code: "HR", status: "Active" }] : []),
      ...(includeSales ? [{ id: 5, code: "SALES", status: "Active" }] : []),
    ],
    rights: [
      { id: 1, module_id: 1, action: "ADD", label: "Add Customer", sort_order: 1, status: "Active" },
      { id: 2, module_id: 1, action: "EDIT", label: "Edit Customer", sort_order: 2, status: "Active" },
      { id: 3, module_id: 1, action: "DELETE", label: "Delete Customer", sort_order: 3, status: "Active" },
      ...(includeProduct
        ? [
            { id: 4, module_id: 2, action: "ADD", label: "Add Product", sort_order: 1, status: "Active" },
            { id: 5, module_id: 2, action: "EDIT", label: "Edit Product", sort_order: 2, status: "Active" },
            { id: 6, module_id: 2, action: "DELETE", label: "Delete Product", sort_order: 3, status: "Active" },
            { id: 7, module_id: 2, action: "ADD_PRICE", label: "Add Price", sort_order: 4, status: "Active" },
            { id: 8, module_id: 2, action: "EDIT_PRICE", label: "Edit Price", sort_order: 5, status: "Active" },
            { id: 9, module_id: 2, action: "DELETE_PRICE", label: "Delete Price", sort_order: 6, status: "Active" },
          ]
        : []),
      ...(includeDepartment
        ? [
            { id: 10, module_id: 3, action: "ADD_DEPARTMENT", label: "Add Department", sort_order: 1, status: "Active" },
            { id: 11, module_id: 3, action: "EDIT_DEPARTMENT", label: "Edit Department", sort_order: 2, status: "Active" },
            { id: 12, module_id: 3, action: "DELETE_DEPARTMENT", label: "Delete Department", sort_order: 3, status: "Active" },
          ]
        : []),
      ...(includeHR
        ? [
            { id: 13, module_id: 4, action: "ADD_JOB", label: "Add Job", sort_order: 1, status: "Active" },
            { id: 14, module_id: 4, action: "ADD_EMPLOYEE", label: "Add Employee", sort_order: 2, status: "Active" },
            { id: 15, module_id: 4, action: "EDIT_EMPLOYEE", label: "Edit Employee", sort_order: 3, status: "Active" },
            { id: 16, module_id: 4, action: "DELETE_EMPLOYEE", label: "Delete Employee", sort_order: 4, status: "Active" },
          ]
        : []),
      ...(includeSales
        ? [
            { id: 17, module_id: 5, action: "ADD_SALE", label: "Add Sale", sort_order: 1, status: "Active" },
            { id: 18, module_id: 5, action: "EDIT_SALE", label: "Edit Sale", sort_order: 2, status: "Active" },
            { id: 19, module_id: 5, action: "DELETE_SALE", label: "Delete Sale", sort_order: 3, status: "Active" },
            { id: 20, module_id: 5, action: "VIEW_SALE_DETAIL", label: "View Sale Details", sort_order: 4, status: "Active" },
          ]
        : []),
    ],
    user_permission: hasGrant
      ? grantActions.map((action) => ({
        user_id: 7,
        right_id: {
          ADD: 1,
          EDIT: 2,
          DELETE: 3,
          PRODUCT_ADD: 4,
          PRODUCT_EDIT: 5,
          PRODUCT_DELETE: 6,
          PRICE_ADD: 7,
          PRICE_EDIT: 8,
          PRICE_DELETE: 9,
          DEPARTMENT_ADD: 10,
          DEPARTMENT_EDIT: 11,
          DEPARTMENT_DELETE: 12,
          JOB_ADD: 13,
          EMPLOYEE_ADD: 14,
          EMPLOYEE_EDIT: 15,
          EMPLOYEE_DELETE: 16,
          SALES_ADD: 17,
          SALES_EDIT: 18,
          SALES_DELETE: 19,
          SALES_VIEW: 20,
        }[action],
        status: grantStatus,
      }))
      : [],
    user_module_access: moduleGrants.map((code) => ({
      user_id: 7,
      module_id: {
        CUSTOMER: 1,
        PRODUCT: 2,
        DEPARTMENT: 3,
        HR: 4,
        SALES: 5,
      }[code],
      status: "Active",
    })),
  };
  const admin = {
    rpc: async (name) => ({
      data: name === "has_approval_setup_token" ? false : null,
      error: null,
    }),
    from(table) {
      if (!data[table]) throw new Error(`Unexpected table: ${table}`);
      const filters = [];
      let columns;
      let requestedRange;
      const missingStatus = () => table === "app_user" && statusColumnMissing &&
        columns.split(",").map((column) => column.trim()).includes("status");
      const result = () => {
        if (missingStatus()) return { data: null, error: { code: "42703" } };
        const rows = data[table].filter((row) => filters.every(([key, value, operator]) =>
          key === "auth_user_id" || (operator === "neq" ? row[key] !== value :
            operator === "in" ? value.includes(row[key]) :
              operator === "ilike"
                ? String(row[key] ?? "").toLowerCase().includes(
                  String(value).replace(/^%|%$/g, "").toLowerCase()
                )
                : row[key] === value)));
        const page = requestedRange ? rows.slice(requestedRange[0], requestedRange[1] + 1) : rows;
        return {
          data: table === "app_user"
            ? page.map((row) => Object.fromEntries(columns.split(",").map((column) => {
              const name = column.trim();
              return [name, row[name]];
            })))
            : page,
          error: null,
          count: rows.length,
        };
      };
      const query = {
        select(value) { columns = value; return query; },
        limit() { return Promise.resolve({ error: missingStatus() ? { code: "42703" } : null }); },
        eq(key, value) { filters.push([key, value]); return query; },
        neq(key, value) { filters.push([key, value, "neq"]); return query; },
        in(key, value) { filters.push([key, value, "in"]); return query; },
        ilike(key, value) { filters.push([key, value, "ilike"]); return query; },
        order() { return query; },
        range(start, end) { requestedRange = [start, end]; return query; },
        maybeSingle() { const value = result(); return Promise.resolve({ ...value, data: value.data?.[0] ?? null }); },
        then(resolve, reject) { return Promise.resolve(result()).then(resolve, reject); },
      };
      return query;
    },
  };
  const user = signedIn ? { id: "auth-id", app_metadata: { must_change_password: mustChangePassword } } : null;
  const record = (name, value) => async () => { calls.push(name); return value; };
  const imports = {
    "server-only": {},
    "next/server": { NextRequest, NextResponse },
    "next/headers": { cookies: async () => ({ getAll: () => [], get: () => undefined, set() {} }) },
    "@supabase/ssr": {
      createServerClient: () => ({
        auth: {
          getUser: async () => ({ data: { user }, error: null }),
          signInWithPassword: async () => ({ data: { user }, error: null }),
          signOut: async () => { calls.push("signOut"); return { error: null }; },
        },
      }),
    },
    "@/lib/supabase-admin": {
      getSupabaseServerConfig: () => ({ url: "http://localhost", anonKey: "test" }),
      createSupabaseAdminClient: () => admin,
    },
    "@/lib/auth-policy.mjs": authPolicy,
    "@/lib/approval-notifications.mjs": {
      ...approvalNotifications,
      dispatchRegistrationNotification: record("dispatch", { status: "sent" }),
      listRetryableRegistrationNotifications: record("notificationList", {
        status: "ok",
        notifications: [],
      }),
    },
    "@/lib/password-setup-reservation.mjs": passwordReservation,
    "@/lib/dashboard-access.mjs": dashboardAccess,
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
    "@/lib/role-lookup.mjs": roleLookup,
    "@/lib/registration-claim.mjs": { verifyRegistrationClaim: () => null, REGISTRATION_CLAIM_COOKIE: "claim" },
    "@/lib/manual-registration.mjs": { activateApprovedManualRegistration: record("activate", { ok: true }) },
    "@/lib/email-verification.mjs": { registrationEmailRedirect: () => "http://localhost:3000/auth/verify-email" },
    "@/lib/admin-provisioning.mjs": {
      ...provisioning,
      provisionRegularUser: record("provision", { ok: true, temporaryPassword: "test" }),
    },
    "@/lib/user-management.mjs": {
      listManagedUsers: record("list", { status: "ok", users: [], total: 0 }),
      updateManagedUser: record("update", { status: "ok" }),
      listPendingUserApprovals: record("approvals", { status: "ok", users: [] }),
      decideUserApproval: record("decide", {
        status: "ok",
        approvalStatus: "Approved",
        wasBlocked: false,
        eventId: "371ce88b-35f6-4bbc-a174-e6c29cfedd44",
      }),
    },
    "@/lib/rights-management.mjs": {
      loadManagedUserRights: record("rights", { status: "ok", modules: [] }),
    },
    "@/lib/rights-management-policy.mjs": rightsPolicy,
    "@/lib/rights-management-write.mjs": {
      ...rightsWrite,
      saveManagedUserRights: record("saveRights", { status: "ok", changedCount: 1 }),
    },
  };
  imports["@/lib/superadmin-route"] = loadRoute("lib/superadmin-route.ts", imports);
  return { imports, calls, data };
}

function request(path, method = "GET", body) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    ...(body ? { body: JSON.stringify(body), headers: { "content-type": "application/json" } } : {}),
  });
}

test("dashboard pages and Sales APIs avoid duplicate Proxy authorization", () => {
  const { imports } = fixture();
  const { config } = loadRoute("proxy.ts", imports);

  assert.equal(config.matcher.includes("/dashboard/:path*"), false);
  assert.equal(config.matcher.includes("/api/sales/:path*"), false);
});

test("module API proxy checks authenticated roles, grants, account state, and mappings", async (t) => {
  const cases = [
    ["unauthenticated", { signedIn: false }, "/api/customers", "GET", 401],
    ["User without grant", { hasGrant: false }, "/api/customers", "GET", 403],
    ["User with active grant", {}, "/api/customers", "GET", 200],
    ["User with inactive grant", { grantStatus: "Inactive" }, "/api/customers", "GET", 403],
    ["Admin without grant has implicit Customer access", { role: "Admin", hasGrant: false }, "/api/customers", "GET", 200],
    ["Admin with grant has Customer access", { role: "Admin", hasGrant: true }, "/api/customers", "GET", 200],
    ["Admin sees unavailable module", { role: "Admin", hasGrant: false }, "/dashboard/customers", "GET", 200],
    ["Admin has implicit Sales list access", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales", "GET", 200],
    ["Admin has implicit Sales header Edit access", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001", "PUT", 200],
    ["Admin has implicit Sales header Delete access", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001", "DELETE", 200],
    ["Admin has implicit Sale Detail Stamp access", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/details", "GET", 200],
    ["Superadmin", { role: "Superadmin", hasGrant: false }, "/api/customers", "GET", 200],
    ["Superadmin has implicit Sales list access", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales", "GET", 200],
    ["Superadmin has implicit Sales header Edit access", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales/TR000001", "PUT", 200],
    ["Superadmin has implicit Sales header Delete access", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales/TR000001", "DELETE", 200],
    ["inactive account", { status: "Inactive" }, "/api/customers", "GET", 401],
    ["pending account", { approval: "Pending" }, "/api/customers", "GET", 403],
    ["rejected account", { approval: "Rejected" }, "/api/customers", "GET", 401],
    ["blocked account", { blocked: true }, "/api/customers", "GET", 401],
    ["password change required", { mustChangePassword: true }, "/api/customers", "GET", 403],
    ["inactive module", { role: "Superadmin", moduleActive: false }, "/api/customers", "GET", 403],
    ["User cannot access the inactive customer list", {}, "/api/customers?deletion=inactive", "GET", 403],
    ["Admin can access the inactive customer list", { role: "Admin", hasGrant: false }, "/api/customers?deletion=inactive", "GET", 200],
    ["Superadmin can access the inactive customer list", { role: "Superadmin", hasGrant: false }, "/api/customers?deletion=inactive", "GET", 200],
    ["unmapped nested API", {}, "/api/customers/1", "GET", 403],
    ["User with DELETE right can delete", { grantActions: ["ADD", "DELETE"] }, "/api/customers/C-010", "DELETE", 200],
    ["User without DELETE right cannot delete", {}, "/api/customers/C-010", "DELETE", 403],
    ["Admin can delete", { role: "Admin", hasGrant: false }, "/api/customers/C-010", "DELETE", 200],
    ["Superadmin can delete", { role: "Superadmin", hasGrant: false }, "/api/customers/C-010", "DELETE", 200],
    ["User with DELETE right cannot restore", { grantActions: ["ADD", "DELETE"] }, "/api/customers/C-010", "PATCH", 403],
    ["Admin can restore", { role: "Admin", hasGrant: false }, "/api/customers/C-010", "PATCH", 200],
    ["Superadmin can restore", { role: "Superadmin", hasGrant: false }, "/api/customers/C-010", "PATCH", 200],
    ["User without EDIT right", {}, "/api/customers", "PUT", 403],
    ["unauthorized mutation", { hasGrant: false }, "/api/customers", "POST", 403],
    ["Department module-only grant permits viewing", { hasGrant: false, includeDepartment: true, moduleGrants: ["DEPARTMENT"] }, "/api/departments", "GET", 200],
    ["Department module-only grant denies Add", { hasGrant: false, includeDepartment: true, moduleGrants: ["DEPARTMENT"] }, "/api/departments", "POST", 403],
    ["Department module-only grant denies Edit", { hasGrant: false, includeDepartment: true, moduleGrants: ["DEPARTMENT"] }, "/api/departments", "PUT", 403],
    ["Department module-only grant denies Delete", { hasGrant: false, includeDepartment: true, moduleGrants: ["DEPARTMENT"] }, "/api/departments/D01", "DELETE", 403],
    ["Department Add right permits only Add", { includeDepartment: true, grantActions: ["DEPARTMENT_ADD"] }, "/api/departments", "POST", 200],
    ["Department Add right does not permit Edit", { includeDepartment: true, grantActions: ["DEPARTMENT_ADD"] }, "/api/departments", "PUT", 403],
    ["Department Edit right permits only Edit", { includeDepartment: true, grantActions: ["DEPARTMENT_EDIT"] }, "/api/departments", "PUT", 200],
    ["Department Edit right does not permit Delete", { includeDepartment: true, grantActions: ["DEPARTMENT_EDIT"] }, "/api/departments/D01", "DELETE", 403],
    ["Department Delete right permits only Delete", { includeDepartment: true, grantActions: ["DEPARTMENT_DELETE"] }, "/api/departments/D01", "DELETE", 200],
    ["Department Delete right does not permit Add", { includeDepartment: true, grantActions: ["DEPARTMENT_DELETE"] }, "/api/departments", "POST", 403],
    ["Department User cannot restore", { includeDepartment: true, grantActions: ["DEPARTMENT_DELETE"] }, "/api/departments/D01", "PATCH", 403],
    ["Department Admin can restore", { role: "Admin", hasGrant: false, includeDepartment: true }, "/api/departments/D01", "PATCH", 200],
    ["Department Superadmin can restore", { role: "Superadmin", hasGrant: false, includeDepartment: true }, "/api/departments/D01", "PATCH", 200],
    ["HR module access permits Employee list API", { includeHR: true, hasGrant: false, moduleGrants: ["HR"] }, "/api/employees", "GET", 200],
    ["HR module access does not permit Employee writes", { includeHR: true, hasGrant: false, moduleGrants: ["HR"] }, "/api/employees", "POST", 403],
    ["Employee Add right permits create", { includeHR: true, grantActions: ["EMPLOYEE_ADD"] }, "/api/employees", "POST", 200],
    ["Employee Edit right permits update", { includeHR: true, grantActions: ["EMPLOYEE_EDIT"] }, "/api/employees/E-001", "PUT", 200],
    ["Employee Add right does not permit update", { includeHR: true, grantActions: ["EMPLOYEE_ADD"] }, "/api/employees/E-001", "PUT", 403],
    ["Employee Edit right does not permit create", { includeHR: true, grantActions: ["EMPLOYEE_EDIT"] }, "/api/employees", "POST", 403],
    ["Employee Delete right permits soft delete", { includeHR: true, grantActions: ["EMPLOYEE_DELETE"] }, "/api/employees/E-001", "DELETE", 200],
    ["Employee Edit right does not permit soft delete", { includeHR: true, grantActions: ["EMPLOYEE_EDIT"] }, "/api/employees/E-001", "DELETE", 403],
    ["Employee User cannot restore even with Delete right", { includeHR: true, grantActions: ["EMPLOYEE_DELETE"] }, "/api/employees/E-001", "PATCH", 403],
    ["User with Edit Sale right can access Sales and its edit options", { includeSales: true, grantActions: ["SALES_EDIT"] }, "/api/sales/options", "GET", 200],
    ["User with Edit Sale right can edit Sales headers", { includeSales: true, grantActions: ["SALES_EDIT"] }, "/api/sales/TR000001", "PUT", 200],
    ["User with Edit Sale right cannot delete Sales headers", { includeSales: true, grantActions: ["SALES_EDIT"] }, "/api/sales/TR000001", "DELETE", 403],
    ["User without View Sale Detail cannot read Stamp data", { includeSales: true, grantActions: ["SALES_EDIT"] }, "/api/sales/TR000001/details", "GET", 403],
    ["Users cannot request inactive Employees", { includeHR: true, hasGrant: false, moduleGrants: ["HR"] }, "/api/employees?deletion=inactive", "GET", 403],
    ["Users cannot request all Employees", { includeHR: true, hasGrant: false, moduleGrants: ["HR"] }, "/api/employees?deletion=all", "GET", 403],
    ["Admin retains Employee list access", { role: "Admin", includeHR: true, hasGrant: false }, "/api/employees", "GET", 200],
    ["Admin can create Employees by default", { role: "Admin", includeHR: true, hasGrant: false }, "/api/employees", "POST", 200],
    ["Admin can edit Employees by default", { role: "Admin", includeHR: true, hasGrant: false }, "/api/employees/E-001", "PUT", 200],
    ["Admin can delete Employees by default", { role: "Admin", includeHR: true, hasGrant: false }, "/api/employees/E-001", "DELETE", 200],
    ["Admin can restore Employees", { role: "Admin", includeHR: true, hasGrant: false }, "/api/employees/E-001", "PATCH", 200],
    ["Superadmin retains Employee list access", { role: "Superadmin", includeHR: true, hasGrant: false }, "/api/employees", "GET", 200],
    ["Superadmin can create Employees by default", { role: "Superadmin", includeHR: true, hasGrant: false }, "/api/employees", "POST", 200],
    ["Superadmin can edit Employees by default", { role: "Superadmin", includeHR: true, hasGrant: false }, "/api/employees/E-001", "PUT", 200],
    ["Superadmin can delete Employees by default", { role: "Superadmin", includeHR: true, hasGrant: false }, "/api/employees/E-001", "DELETE", 200],
    ["Superadmin can restore Employees", { role: "Superadmin", includeHR: true, hasGrant: false }, "/api/employees/E-001", "PATCH", 200],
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

test("Sales transaction and payment routes enforce existing Proxy rights", async (t) => {
  const cases = [
    ["Admin can view transaction details implicitly", { role: "Admin", includeSales: true, hasGrant: false }, "/dashboard/sales/TR000001", "GET", 200],
    ["Superadmin can view transaction details implicitly", { role: "Superadmin", includeSales: true, hasGrant: false }, "/dashboard/sales/TR000001", "GET", 200],
    ["User with View Sale Detail can view transaction details", { includeSales: true, grantActions: ["SALES_VIEW"] }, "/dashboard/sales/TR000001", "GET", 200],
    ["User without View Sale Detail cannot view transaction details", { includeSales: true, grantActions: ["SALES_EDIT"] }, "/dashboard/sales/TR000001", "GET", 307],
    ["Admin can read payment history implicitly", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments", "GET", 200],
    ["Superadmin can read payment history implicitly", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments", "GET", 200],
    ["User with View Sale Detail can read payment history", { includeSales: true, grantActions: ["SALES_VIEW"] }, "/api/sales/TR000001/payments", "GET", 200],
    ["User without View Sale Detail cannot read payment history", { includeSales: true, grantActions: ["SALES_EDIT"] }, "/api/sales/TR000001/payments", "GET", 403],
    ["Admin can record a payment", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments", "POST", 200],
    ["Superadmin can record a payment", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments", "POST", 200],
    ["User with View Sale Detail cannot record a payment", { includeSales: true, grantActions: ["SALES_VIEW"] }, "/api/sales/TR000001/payments", "POST", 403],
    ["Admin can edit a payment", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments/OR000001", "PUT", 200],
    ["Superadmin can edit a payment", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments/OR000001", "PUT", 200],
    ["User with View Sale Detail cannot edit a payment", { includeSales: true, grantActions: ["SALES_VIEW"] }, "/api/sales/TR000001/payments/OR000001", "PUT", 403],
    ["Admin can delete a payment", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments/OR000001", "DELETE", 200],
    ["Superadmin can delete a payment", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments/OR000001", "DELETE", 200],
    ["User with View Sale Detail cannot delete a payment", { includeSales: true, grantActions: ["SALES_VIEW"] }, "/api/sales/TR000001/payments/OR000001", "DELETE", 403],
    ["Admin can restore a payment", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments/OR000001", "PATCH", 200],
    ["Superadmin can restore a payment", { role: "Superadmin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments/OR000001", "PATCH", 200],
    ["User with View Sale Detail cannot restore a payment", { includeSales: true, grantActions: ["SALES_VIEW"] }, "/api/sales/TR000001/payments/OR000001", "PATCH", 403],
    ["Unsupported nested payment methods remain blocked", { role: "Admin", includeSales: true, hasGrant: false }, "/api/sales/TR000001/payments/OR000001", "GET", 403],
  ];

  for (const [label, options, path, method, expected] of cases) {
    await t.test(label, async () => {
      const { imports } = fixture(options);
      const { proxy } = loadRoute("proxy.ts", imports);
      const response = await proxy(request(path, method));
      assert.equal(response.status, expected);
      if (expected === 200) {
        assert.equal(response.headers.get("x-middleware-next"), "1");
      } else if (method === "GET" && !path.startsWith("/api/")) {
        assert.equal(
          new URL(response.headers.get("location")).pathname,
          "/no-access"
        );
      }
    });
  }
});

test("Sales restore routes require existing Delete rights and administrator roles", async (t) => {
  const cases = [
    { role: "Admin", method: "PATCH", path: "/api/sales/TR000001", expected: 200 },
    { role: "Superadmin", method: "PATCH", path: "/api/sales/TR000001", expected: 200 },
    { role: "User", grantActions: ["SALES_DELETE"], method: "PATCH", path: "/api/sales/TR000001", expected: 403 },
    { role: "Admin", method: "PATCH", path: "/api/sales/TR000001/details/P-001", expected: 200 },
    { role: "Superadmin", method: "PATCH", path: "/api/sales/TR000001/details/P-001", expected: 200 },
    { role: "User", method: "PATCH", path: "/api/sales/TR000001/details/P-001", expected: 403 },
    { role: "User", method: "DELETE", path: "/api/sales/TR000001/details/P-001", expected: 200 },
  ];

  for (const { expected, ...options } of cases) {
    await t.test(`${options.role} ${options.method} ${options.path}`, async () => {
      const { imports, data } = fixture({
        includeSales: true,
        ...options,
      });
      data.rights.push({
        id: 21,
        module_id: 5,
        action: "DELETE_SALE_DETAIL",
        label: "Delete Sale Detail",
        sort_order: 5,
        status: "Active",
      });
      if (options.role === "User" && options.method === "DELETE") {
        data.user_permission.push({
          user_id: 7,
          right_id: 21,
          status: "Active",
        });
      }

      const { proxy } = loadRoute("proxy.ts", imports);
      const response = await proxy(request(options.path, options.method));
      assert.equal(response.status, expected);
    });
  }
});

test("HR navigation routes require HR access and Department remains independent in the proxy", async (t) => {
  const cases = [
    ["HR-only access allows Employees", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["HR"] }, "/dashboard/employees", 200],
    ["HR-only access allows Jobs", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["HR"] }, "/dashboard/jobs", 200],
    ["HR-only access allows the parent", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["HR"] }, "/dashboard/human-resources", 200],
    ["HR-only access does not allow Departments", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["HR"] }, "/dashboard/departments", 307],
    ["Department-only access allows Departments", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["DEPARTMENT"] }, "/dashboard/departments", 200],
    ["Department-only access does not allow the parent", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["DEPARTMENT"] }, "/dashboard/human-resources", 307],
    ["Department-only access does not allow Employees", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["DEPARTMENT"] }, "/dashboard/employees", 307],
    ["Department-only access does not allow Jobs", { includeHR: true, includeDepartment: true, hasGrant: false, moduleGrants: ["DEPARTMENT"] }, "/dashboard/jobs", 307],
    ["No HR submodule access denies the parent", { includeHR: true, includeDepartment: true, hasGrant: false }, "/dashboard/human-resources", 307],
    ["No HR access denies Employees", { includeHR: true, hasGrant: false }, "/dashboard/employees", 307],
    ["No HR access denies Jobs", { includeHR: true, hasGrant: false }, "/dashboard/jobs", 307],
    ["Admin retains implicit access to every HR submodule", { role: "Admin", includeHR: true, includeDepartment: true, hasGrant: false }, "/dashboard/departments", 200],
    ["Superadmin retains implicit access to every HR submodule", { role: "Superadmin", includeHR: true, includeDepartment: true, hasGrant: false }, "/dashboard/jobs", 200],
  ];

  for (const [label, options, path, expected] of cases) {
    await t.test(label, async () => {
      const { imports } = fixture(options);
      const { proxy } = loadRoute("proxy.ts", imports);
      const response = await proxy(request(path));
      assert.equal(response.status, expected);
      if (expected === 200) {
        assert.equal(response.headers.get("x-middleware-next"), "1");
      } else {
        assert.equal(new URL(response.headers.get("location")).pathname, "/no-access");
      }
    });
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

test("login and password setup deny inactive and blocked accounts", async () => {
  for (const options of [{ status: "Inactive" }, { blocked: true }]) {
    const login = fixture(options);
    const { POST: signIn } = loadRoute("app/api/auth/login/route.ts", login.imports);
    const signInResponse = await signIn(request("/api/auth/login", "POST", {
      email: "test@example.invalid", password: "password",
    }));
    assert.equal(signInResponse.status, 403);
    assert.deepEqual(login.calls, ["signOut"]);

    const setup = fixture(options);
    const { POST: setPassword } = loadRoute("app/api/auth/set-password/route.ts", setup.imports);
    const setupResponse = await setPassword(request("/api/auth/set-password", "POST", { password: "new-password" }));
    assert.equal(setupResponse.status, 403);
    assert.deepEqual(setup.calls, []);
  }
});


test("registration claims and authenticated sessions cannot set a password without an approval token", async () => {
  for (const claim of [false, true]) {
    for (const approval of ["Approved", "Pending"]) {
      const { imports } = fixture({ mustChangePassword: true, approval });
      let updates = 0;
      imports["@/lib/supabase-admin"].createSupabaseAdminClient = () => {
        updates++;
        throw new Error("Missing token must not reach the database");
      };
      if (claim) {
        imports["@/lib/registration-claim.mjs"].verifyRegistrationClaim =
          () => "registration-id";
      }
      const { POST: setPassword } = loadRoute(
        "app/api/auth/set-password/route.ts",
        imports
      );
      const response = await setPassword(
        request("/api/auth/set-password", "POST", {
          password: "new-password",
        })
      );
      assert.equal(response.status, 403);
      assert.equal(updates, 0);
    }
  }
});

test("approval setup link is claimed before Auth update and consumed after confirmation", async () => {
  const { imports } = fixture();
  const admin = imports["@/lib/supabase-admin"].createSupabaseAdminClient();
  const eventId = "371ce88b-35f6-4bbc-a174-e6c29cfedd44";
  const authUserId = "00000000-0000-4000-8000-000000000101";
  const secret = "test-approval-secret-for-unit-tests";
  const token = deriveApprovalSetupToken(eventId, 0, secret);
  const rpcCalls = [];
  const steps = [];
  admin.rpc = async (name, args) => {
    rpcCalls.push({ name, args });
    if (name === "get_approval_setup_token") {
      return {
        data: {
          token_hash_hex: hashApprovalSetupToken(token),
          generation: 0,
          expires_at: new Date(Date.now() + 60_000).toISOString(),
          used_at: null,
          revoked_at: null,
          status: "Active",
          approval_status: "Approved",
          is_blocked: false,
          email_verified_at: null,
          auth_user_id: authUserId,
        },
        error: null,
      };
    }
    if (name === "redeem_approval_setup_token") {
      return {
        data: { auth_user_id: authUserId, reservation_id: args.p_reservation_id },
        error: null,
      };
    }
    if (name === "complete_approval_setup_redemption") {
      steps.push("complete");
      return { data: true, error: null };
    }
    throw new Error(`Unexpected RPC: ${name}`);
  };
  let updatedUser;
  admin.auth = {
    admin: {
      getUserById: async () => ({
        data: { user: { app_metadata: { must_change_password: true } } },
        error: null,
      }),
      updateUserById: async (id, values) => {
        steps.push("auth-update");
        updatedUser = { id, values };
        return { data: { user: { id } }, error: null };
      },
    },
  };
  const previous = process.env.APPROVAL_SETUP_TOKEN_SECRET;
  process.env.APPROVAL_SETUP_TOKEN_SECRET = secret;
  try {
    const { POST: setPassword } = loadRoute(
      "app/api/auth/set-password/route.ts",
      imports
    );
    const validation = await setPassword(
      request("/api/auth/set-password", "POST", {
        action: "validate",
        setupToken: token,
      })
    );
    assert.equal(validation.status, 200);
    assert.deepEqual(await validation.json(), { valid: true });
    assert.deepEqual(rpcCalls.map(({ name }) => name), ["get_approval_setup_token"]);
    const response = await setPassword(
      request("/api/auth/set-password", "POST", {
        password: "new-password",
        setupToken: token,
      })
    );
    assert.equal(response.status, 200);
    assert.deepEqual(rpcCalls.map(({ name }) => name), [
      "get_approval_setup_token",
      "get_approval_setup_token",
      "redeem_approval_setup_token",
      "complete_approval_setup_redemption",
    ]);
    assert.deepEqual(steps, ["auth-update", "complete"]);
    assert.equal(updatedUser.id, authUserId);
    assert.equal(updatedUser.values.password, "new-password");
    assert.equal(updatedUser.values.email_confirm, true);
    assert.equal(updatedUser.values.app_metadata.must_change_password, false);
    assert.equal(
      rpcCalls.some(({ args }) =>
        Object.values(args).some((value) => value === token)
      ),
      false
    );
  } finally {
    if (previous === undefined) delete process.env.APPROVAL_SETUP_TOKEN_SECRET;
    else process.env.APPROVAL_SETUP_TOKEN_SECRET = previous;
  }
});

test("pending, expired, used and malformed approval links cannot update passwords", async () => {
  const eventId = "371ce88b-35f6-4bbc-a174-e6c29cfedd44";
  const secret = "test-approval-secret-for-unit-tests";
  const token = deriveApprovalSetupToken(eventId, 0, secret);
  const previous = process.env.APPROVAL_SETUP_TOKEN_SECRET;
  process.env.APPROVAL_SETUP_TOKEN_SECRET = secret;
  try {
    for (const [rawToken, changes] of [
      [token, { approval_status: "Pending" }],
      [token, { expires_at: new Date(Date.now() - 1000).toISOString() }],
      [token, { used_at: new Date().toISOString() }],
      ["malformed", {}],
    ]) {
      const { imports } = fixture();
      const admin = imports["@/lib/supabase-admin"].createSupabaseAdminClient();
      const calls = [];
      admin.rpc = async (name) => {
        calls.push(name);
        assert.equal(name, "get_approval_setup_token");
        return { data: {
          token_hash_hex: hashApprovalSetupToken(token), generation: 0,
          expires_at: new Date(Date.now() + 60_000).toISOString(),
          used_at: null, revoked_at: null, status: "Active",
          approval_status: "Approved", is_blocked: false,
          email_verified_at: new Date().toISOString(), auth_user_id: "auth-user",
          ...changes,
        }, error: null };
      };
      admin.auth = { admin: { updateUserById: () => assert.fail("Invalid token must not update Auth") } };
      const { POST } = loadRoute("app/api/auth/set-password/route.ts", imports);
      for (const body of [
        { action: "validate", setupToken: rawToken },
        { password: "new-password", setupToken: rawToken },
      ]) {
        const response = await POST(request("/api/auth/set-password", "POST", body));
        assert.equal(response.status, 400);
        assert.match((await response.json()).error, /invalid or has expired/);
      }
      assert.equal(calls.includes("redeem_approval_setup_token"), false);
    }
  } finally {
    if (previous === undefined) delete process.env.APPROVAL_SETUP_TOKEN_SECRET;
    else process.env.APPROVAL_SETUP_TOKEN_SECRET = previous;
  }
});

test("login rejects pending and incomplete setup, then redirects completed accounts to dashboard", async () => {
  for (const [options, expected, redirect] of [
    [{ approval: "Pending" }, 403, null],
    [{ mustChangePassword: true }, 403, null],
    [{ mustChangePassword: false }, 200, "/dashboard"],
  ]) {
    const { imports, calls } = fixture(options);
    const { POST } = loadRoute("app/api/auth/login/route.ts", imports);
    const response = await POST(request("/api/auth/login", "POST", {
      email: "test@example.invalid", password: "password",
    }));
    assert.equal(response.status, expected);
    const body = await response.json();
    if (redirect) assert.equal(body.redirect, redirect);
    else assert.deepEqual(calls, ["signOut"]);
  }
});

test("uncertain approval password updates keep the token claim for operator recovery", async () => {
  const { imports } = fixture();
  const authUserId = "00000000-0000-4000-8000-000000000101";
  let updateStarted = false;
  let finalized = false;
  imports["@/lib/supabase-admin"] = {
    getSupabaseServerConfig: () => ({
      url: "http://localhost",
      anonKey: "test",
      serviceRoleKey: "test-service-role",
    }),
    createSupabaseAdminClient: () => ({
      auth: {
        admin: {
          getUserById: async () => ({
            data: {
              user: {
                app_metadata: { must_change_password: true },
              },
            },
            error: null,
          }),
          updateUserById: async () => {
            updateStarted = true;
            throw new Error("network response lost");
          },
        },
      },
    }),
  };
  imports["@/lib/approval-notifications.mjs"] = {
    ...approvalNotifications,
    inspectApprovalSetupToken: async () => ({
      status: "ok",
      eventId: "371ce88b-35f6-4bbc-a174-e6c29cfedd44",
      authUserId,
    }),
    redeemApprovalSetupToken: async () => ({
      status: "ok",
      authUserId,
      reservationId: "22222222-2222-4222-8222-222222222201",
    }),
    completeApprovalSetupRedemption: async () => {
      finalized = true;
      return { status: "ok" };
    },
  };

  const { POST: setPassword } = loadRoute(
    "app/api/auth/set-password/route.ts",
    imports
  );
  const response = await setPassword(
    request("/api/auth/set-password", "POST", {
      password: "new-password",
      setupToken: "opaque-token",
    })
  );
  const body = await response.json();

  assert.equal(response.status, 503);
  assert.match(body.error, /outcome is being checked/);
  assert.equal(updateStarted, true);
  assert.equal(finalized, false);
});

test("password setup links and pending confirmation are not redirected by an unrelated session", async () => {
  for (const options of [{ signedIn: false }, { approval: "Pending" }, { mustChangePassword: true }, {}]) {
    const { imports } = fixture(options);
    const { proxy } = loadRoute("proxy.ts", imports);
    for (const path of ["/set-password", "/approval-pending"]) {
      const response = await proxy(request(path));
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("x-middleware-next"), "1");
    }
  }
});

test("missing status schema is fail-closed for login and supported for proxy legacy schemas", async () => {
  const login = fixture({ statusColumnMissing: true });
  const { POST: signIn } = loadRoute("app/api/auth/login/route.ts", login.imports);
  const response = await signIn(request("/api/auth/login", "POST", {
    email: "test@example.invalid", password: "password",
  }));
  assert.equal(response.status, 503);
  assert.deepEqual(login.calls, ["signOut"]);

  const { imports } = fixture({ statusColumnMissing: true });
  const { proxy } = loadRoute("proxy.ts", imports);
  assert.equal((await proxy(request("/api/customers"))).status, 200);
});

test("user management page permits eligible administrators only in the proxy", async () => {
  for (const [role, status] of [["User", 307], ["Admin", 200], ["Superadmin", 200]]) {
    const { imports } = fixture({ role, hasGrant: false });
    const { proxy } = loadRoute("proxy.ts", imports);
    const response = await proxy(request("/dashboard/users"));
    assert.equal(response.status, status);
    if (role === "User") assert.equal(new URL(response.headers.get("location")).pathname, "/no-access");
  }
});

test("Admin can access implemented Product reads and writes but not unfinished module APIs", async () => {
  const { imports, data } = fixture({ role: "Admin", hasGrant: true });
  data.module.push({ id: 2, code: "PRODUCT", status: "Active" });
  data.rights.push({
    id: 4, module_id: 2, action: "ADD", label: "Add Product",
    sort_order: 1, status: "Active",
  });
  data.rights.push({
    id: 5, module_id: 2, action: "EDIT", label: "Edit Product",
    sort_order: 2, status: "Active",
  });
  const { proxy } = loadRoute("proxy.ts", imports);
  for (const slug of ["human-resources", "sales", "reports"]) {
    for (const method of ["GET", "POST", "PUT", "PATCH", "DELETE"]) {
      for (const suffix of ["", "/1"]) {
        const response = await proxy(request(`/api/${slug}${suffix}`, method));
        assert.equal(response.status, 403, `${method} ${slug}${suffix}`);
      }
    }
  }
  assert.equal((await proxy(request("/api/products", "GET"))).status, 200);
  assert.equal((await proxy(request("/api/products", "POST"))).status, 200);
  assert.equal((await proxy(request("/api/products", "PUT"))).status, 200);
  for (const method of ["PATCH", "DELETE"]) {
    assert.equal((await proxy(request("/api/products", method))).status, 403);
  }
  assert.equal((await proxy(request("/api/products/1", "GET"))).status, 403);
  assert.equal((await proxy(request("/api/products/1", "POST"))).status, 403);
  assert.equal((await proxy(request("/api/products/1", "PUT"))).status, 403);
});

test("Product item API proxy enforces Delete rights and administrator-only Restore", async () => {
  const cases = [
    { role: "User", grantActions: ["PRODUCT_DELETE"], method: "DELETE", status: 200 },
    { role: "User", grantActions: ["PRODUCT_DELETE"], method: "PATCH", status: 403 },
    { role: "User", grantActions: ["PRODUCT_EDIT"], method: "DELETE", status: 403 },
    { role: "Admin", hasGrant: false, method: "DELETE", status: 200 },
    { role: "Admin", hasGrant: false, method: "PATCH", status: 200 },
    { role: "Superadmin", hasGrant: false, method: "DELETE", status: 200 },
    { role: "Superadmin", hasGrant: false, method: "PATCH", status: 200 },
  ];

  for (const { status, ...options } of cases) {
    const { imports } = fixture({ includeProduct: true, ...options });
    const { proxy } = loadRoute("proxy.ts", imports);
    assert.equal(
      (await proxy(request("/api/products/P-100", options.method))).status,
      status,
      `${options.role} ${options.method}`
    );
  }
});

test("server-side right checks enforce Customer actions and allow Admin Product access", async () => {
  const adminFixture = fixture({ role: "Admin", hasGrant: false });
  adminFixture.data.module.push({ id: 2, code: "PRODUCT", status: "Active" });
  adminFixture.data.rights.push(
    { id: 2, module_id: 1, action: "EDIT", label: "Edit Customer", sort_order: 2, status: "Active" },
    { id: 3, module_id: 2, action: "ADD", label: "Add Product", sort_order: 1, status: "Active" },
  );
  const adminRights = loadRoute("lib/require-right.ts", adminFixture.imports).requireRight;

  assert.equal((await adminRights("CUSTOMER", "ADD")).status, "ok");
  assert.equal((await adminRights("CUSTOMER", "EDIT")).status, "ok");
  assert.equal((await adminRights("PRODUCT", "ADD")).status, "ok");

  const superadminFixture = fixture({ role: "Superadmin", hasGrant: false });
  const superadminRights = loadRoute("lib/require-right.ts", superadminFixture.imports).requireRight;
  assert.equal((await superadminRights("CUSTOMER", "ADD")).status, "ok");

  const userFixture = fixture({ role: "User", hasGrant: true });
  const userRights = loadRoute("lib/require-right.ts", userFixture.imports).requireRight;
  assert.equal((await userRights("CUSTOMER", "ADD")).status, "ok");
  assert.equal((await userRights("CUSTOMER", "EDIT")).status, "forbidden");
});

test("Customer, Product, and Price History rights permit only each assigned User action", async () => {
  const moduleActions = [
    { right: "ADD", module: "CUSTOMER", action: "ADD" },
    { right: "EDIT", module: "CUSTOMER", action: "EDIT" },
    { right: "DELETE", module: "CUSTOMER", action: "DELETE" },
    { right: "PRODUCT_ADD", module: "PRODUCT", action: "ADD" },
    { right: "PRODUCT_EDIT", module: "PRODUCT", action: "EDIT" },
    { right: "PRODUCT_DELETE", module: "PRODUCT", action: "DELETE" },
    { right: "PRICE_ADD", module: "PRODUCT", action: "ADD_PRICE" },
    { right: "PRICE_EDIT", module: "PRODUCT", action: "EDIT_PRICE" },
    { right: "PRICE_DELETE", module: "PRODUCT", action: "DELETE_PRICE" },
  ];

  for (const grant of [null, ...moduleActions.map((item) => item.right)]) {
    const { imports } = fixture({
      role: "User",
      includeProduct: true,
      grantActions: grant ? [grant] : [],
    });
    const { requireRight } = loadRoute("lib/require-right.ts", imports);

    for (const item of moduleActions) {
      const access = await requireRight(item.module, item.action);
      assert.equal(
        access.status,
        grant === item.right ? "ok" : "forbidden",
        `${grant ?? "no right"} attempting ${item.module}/${item.action}`
      );
    }

    for (const moduleCode of ["CUSTOMER", "PRODUCT"]) {
      const canView = moduleActions.some(
        (item) => item.right === grant && item.module === moduleCode
      );
      assert.equal(
        (await requireRight(moduleCode)).status,
        canView ? "ok" : "forbidden",
        `${grant ?? "no right"} viewing ${moduleCode}`
      );
    }
  }

  for (const role of ["Admin", "Superadmin"]) {
    const { imports } = fixture({
      role,
      includeProduct: true,
      hasGrant: false,
    });
    const { requireRight } = loadRoute("lib/require-right.ts", imports);

    for (const item of moduleActions) {
      assert.equal(
        (await requireRight(item.module, item.action)).status,
        "ok",
        `${role} accessing ${item.module}/${item.action}`
      );
    }
    assert.equal((await requireRight("CUSTOMER")).status, "ok");
    assert.equal((await requireRight("PRODUCT")).status, "ok");
  }
});

test("server-side Product authorization keeps actor identity out of dashboard access responses", async () => {
  const { imports } = fixture({
    role: "User",
    includeProduct: true,
    grantActions: ["PRODUCT_DELETE"],
  });
  const { getDashboardAccess, requireRight } = loadRoute(
    "lib/require-right.ts",
    imports
  );
  const dashboardAccess = await getDashboardAccess();
  const mutationAccess = await requireRight("PRODUCT", "DELETE");

  assert.equal(dashboardAccess.status, "ok");
  assert.equal("authUserId" in dashboardAccess, false);
  assert.equal(mutationAccess.status, "ok");
  assert.equal(mutationAccess.authUserId, "auth-id");
});


test("Department handlers authorize independent writes and call the audited RPC", async () => {
  const operations = [
    { right: "DEPARTMENT_ADD", action: "ADD", method: "POST" },
    { right: "DEPARTMENT_EDIT", action: "EDIT", method: "PUT" },
    { right: "DEPARTMENT_DELETE", action: "DELETE", method: "DELETE" },
  ];

  async function invoke(
    options,
    operation,
    rpcResponse = { data: true, error: null },
    departmentCode = "D01"
  ) {
    const { imports } = fixture({
      includeDepartment: true,
      ...options,
    });
    const admin = imports["@/lib/supabase-admin"].createSupabaseAdminClient();
    const rpcCalls = [];
    admin.rpc = async (name, args) => {
      rpcCalls.push({ name, args });
      return rpcResponse;
    };
    imports["@/lib/require-right"] = loadRoute(
      "lib/require-right.ts",
      imports
    );
    const collection = loadRoute("app/api/departments/route.ts", imports);
    const item = loadRoute("app/api/departments/[departmentCode]/route.ts", imports);
    const handlers =
      operation.method === "DELETE" || operation.method === "PATCH"
        ? item
        : collection;
    const handler = handlers[operation.method];
    const input = request(
      operation.method === "DELETE" || operation.method === "PATCH"
        ? `/api/departments/${departmentCode}`
        : "/api/departments",
      operation.method,
      operation.method === "POST" || operation.method === "PUT"
        ? { department_code: departmentCode, department_name: "Department" }
        : undefined
    );
    const response = await handler(
      input,
      { params: Promise.resolve({ departmentCode }) }
    );
    return { response, rpcCalls };
  }

  for (const grant of [null, ...operations.map((operation) => operation.right)]) {
    for (const operation of operations) {
      const { response, rpcCalls } = await invoke(
        {
          role: "User",
          hasGrant: grant !== null,
          grantActions: grant ? [grant] : [],
        },
        operation
      );
      const allowed = grant === operation.right;
      assert.equal(
        response.status,
        allowed ? operation.method === "POST" ? 201 : 200 : 403,
        `${grant ?? "no right"} attempting Department ${operation.action}`
      );
      assert.equal(rpcCalls.length, allowed ? 1 : 0);
      if (allowed) {
        assert.equal(rpcCalls[0].name, "manage_department");
        assert.equal(rpcCalls[0].args.p_action, operation.action);
        assert.equal(rpcCalls[0].args.p_deptcode, "D01");
        assert.equal(rpcCalls[0].args.p_actor_auth_user_id, "auth-id");
      }
    }
  }

  for (const operation of [
    ...operations,
    { action: "RESTORE", method: "PATCH" },
  ]) {
    const { response, rpcCalls } = await invoke(
      { role: "Admin", hasGrant: false },
      operation,
      undefined,
      "D00001"
    );
    assert.equal(response.status, 400, `${operation.action} rejects overlong codes`);
    assert.equal(rpcCalls.length, 0);
  }

  for (const role of ["Admin", "Superadmin"]) {
    for (const operation of operations) {
      const { response, rpcCalls } = await invoke(
        { role, hasGrant: false },
        operation
      );
      assert.equal(response.status, operation.method === "POST" ? 201 : 200);
      assert.equal(rpcCalls.length, 1);
    }

    const { response, rpcCalls } = await invoke(
      { role, hasGrant: false },
      { action: "RESTORE", method: "PATCH" }
    );
    assert.equal(response.status, 200);
    assert.equal(rpcCalls[0].args.p_action, "RESTORE");
  }

  const userRestore = await invoke(
    { role: "User", grantActions: ["DEPARTMENT_DELETE"] },
    { action: "RESTORE", method: "PATCH" }
  );
  assert.equal(userRestore.response.status, 403);
  assert.equal(userRestore.rpcCalls.length, 0);

  const blockedDelete = await invoke(
    { role: "User", grantActions: ["DEPARTMENT_DELETE"] },
    operations[2],
    {
      data: null,
      error: {
        code: "P0001",
        message: "Cannot delete department row: 1 active related record(s) still exist.",
      },
    }
  );
  assert.equal(blockedDelete.response.status, 409);
  assert.equal(blockedDelete.rpcCalls.length, 1);
});

test("Department list API limits Users to active rows and administrators to inactive filters", async () => {
  const departmentRows = [
    { deptcode: "AC", deptname: "Accounting", is_deleted: false, stamp: "CREATED admin" },
    { deptcode: "IT", deptname: "Information Technology", is_deleted: true, stamp: "DELETED admin" },
  ];

  const userFixture = fixture({
    role: "User",
    hasGrant: false,
    includeDepartment: true,
    moduleGrants: ["DEPARTMENT"],
  });
  userFixture.data.department = departmentRows;
  userFixture.imports["@/lib/require-right"] = loadRoute(
    "lib/require-right.ts",
    userFixture.imports
  );
  const { GET: userGet } = loadRoute(
    "app/api/departments/route.ts",
    userFixture.imports
  );
  const activeResponse = await userGet(request("/api/departments?deletion=active"));
  assert.equal(activeResponse.status, 200);
  assert.deepEqual(await activeResponse.json(), {
    departments: [{ department_code: "AC", department_name: "Accounting" }],
  });
  const searchResponse = await userGet(
    request("/api/departments?deletion=active&search=accounting")
  );
  assert.equal(searchResponse.status, 200);
  assert.deepEqual(await searchResponse.json(), {
    departments: [{ department_code: "AC", department_name: "Accounting" }],
  });
  assert.equal(
    (await userGet(request("/api/departments?deletion=inactive"))).status,
    403
  );

  const adminFixture = fixture({ role: "Admin", hasGrant: false, includeDepartment: true });
  adminFixture.data.department = departmentRows;
  adminFixture.imports["@/lib/require-right"] = loadRoute(
    "lib/require-right.ts",
    adminFixture.imports
  );
  const { GET: adminGet } = loadRoute(
    "app/api/departments/route.ts",
    adminFixture.imports
  );
  const inactiveResponse = await adminGet(request("/api/departments?deletion=inactive"));
  assert.equal(inactiveResponse.status, 200);
  assert.deepEqual(await inactiveResponse.json(), {
    departments: [{
      department_code: "IT",
      department_name: "Information Technology",
      is_deleted: true,
      stamp: "DELETED admin",
    }],
    counts: { active: 1, inactive: 1, all: 2 },
  });
});

test("Department UI exposes each action independently and keeps Restore administrative", () => {
  const React = require("react");
  const styles = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
  assert.match(styles, /\.um-row-actions\s*\{[^}]*gap:\s*7px/s);

  function renderDepartmentList(props, departments, form = null) {
    let stateIndex = 0;
    const stateValues = [
      departments,
      { active: 1, inactive: 1, all: 2 },
      "active",
      "",
      false,
      "",
      form,
      "",
      "",
      "",
      false,
      null,
      0,
    ];
    const imports = {
      react: {
        ...React,
        useEffect() {},
        useState(initialValue) {
          const value = stateValues[stateIndex++];
          return [value === undefined ? initialValue : value, () => {}];
        },
      },
    };
    const { DepartmentList } = loadRoute(
      "components/department-list.tsx",
      imports
    );
    return renderToStaticMarkup(React.createElement(DepartmentList, props));
  }

  const active = [{ department_code: "IT", department_name: "Information Technology" }];
  const baseProps = {
    role: "User",
    canAddDepartment: false,
    canEditDepartment: false,
    canDeleteDepartment: false,
    canRestoreDepartment: false,
  };

  const adminTotals = renderDepartmentList(
    { ...baseProps, role: "Admin", canViewAdministrativeFields: true },
    [{ department_code: "AC", department_name: "Accounting", is_deleted: false }]
  );
  assert.match(adminTotals, /Active \(\d+\)/);
  assert.match(adminTotals, /Inactive \(\d+\)/);
  assert.match(adminTotals, /All \(\d+\)/);

  const viewOnly = renderDepartmentList(baseProps, active);
  assert.doesNotMatch(viewOnly, />Add Department</);
  assert.doesNotMatch(viewOnly, />Edit</);
  assert.doesNotMatch(viewOnly, />Delete</);

  const addOnly = renderDepartmentList(
    { ...baseProps, canAddDepartment: true },
    active
  );
  assert.match(addOnly, />Add Department</);
  assert.doesNotMatch(addOnly, />Edit</);
  assert.doesNotMatch(addOnly, />Delete</);

  const departmentForm = renderDepartmentList(
    { ...baseProps, canAddDepartment: true },
    active,
    { mode: "create", department_code: "IT", department_name: "" }
  );
  assert.match(departmentForm, /maxLength="5"/);
  assert.match(departmentForm, /placeholder="e\.g\. IT"/);
  assert.doesNotMatch(departmentForm, /Up to 3 characters|Enter the department name/);

  const editOnly = renderDepartmentList(
    { ...baseProps, canEditDepartment: true },
    active
  );
  assert.match(editOnly, />Edit</);
  assert.doesNotMatch(editOnly, />Delete</);
  assert.doesNotMatch(editOnly, />Add Department</);

  const deleteOnly = renderDepartmentList(
    { ...baseProps, canDeleteDepartment: true },
    active
  );
  assert.match(deleteOnly, />Delete</);
  assert.doesNotMatch(deleteOnly, />Edit</);
  assert.doesNotMatch(deleteOnly, />Add Department</);

  const inactive = [{
    department_code: "IT",
    department_name: "Information Technology",
    is_deleted: true,
    stamp: "DELETED admin 2026-01-01 10:00 AM",
  }];
  const userInactive = renderDepartmentList(baseProps, inactive);
  assert.doesNotMatch(userInactive, />Restore</);

  const adminRestore = renderDepartmentList(
    { ...baseProps, role: "Admin", canRestoreDepartment: true },
    inactive
  );
  assert.match(adminRestore, />Restore</);
  assert.doesNotMatch(adminRestore, />Edit</);
  assert.doesNotMatch(adminRestore, />Delete</);
});

test("Customer, Product, and Department pages render their implemented list components", async () => {
  // Keep the existing test body from your branch here.
});

test("Dashboard module page maps role grants to Customer, Product, and Price History controls", async () => {
  const { imports, data } = fixture({ role: "Admin", hasGrant: false });
  data.module = dashboardPolicy.MODULES.map((module, index) => ({
    id: index + 1, code: module.code, status: "Active",
  }));
  data.rights = dashboardPolicy.MODULES.map((module, index) => ({
    id: index + 1, module_id: index + 1, action: "VIEW",
    label: `View ${module.name}`, sort_order: 1, status: "Active",
  }));

  const actionRights = [
    { id: 100, module_id: 1, action: "ADD", label: "Add Customer" },
    { id: 101, module_id: 1, action: "EDIT", label: "Edit Customer" },
    { id: 102, module_id: 1, action: "DELETE", label: "Delete Customer" },
    { id: 103, module_id: 2, action: "ADD", label: "Add Product" },
    { id: 104, module_id: 2, action: "EDIT", label: "Edit Product" },
    { id: 105, module_id: 2, action: "DELETE", label: "Delete Product" },
    { id: 106, module_id: 2, action: "ADD_PRICE", label: "Add Price" },
    { id: 107, module_id: 2, action: "EDIT_PRICE", label: "Edit Price" },
    { id: 108, module_id: 2, action: "DELETE_PRICE", label: "Delete Price" },
  ].map((right, index) => ({
    ...right,
    sort_order: index + 2,
    status: "Active",
  }));

  data.rights.push(...actionRights);

  data.rights.push(
    { id: 109, module_id: 6, action: "ADD_DEPARTMENT", label: "Add Department", sort_order: 1, status: "Active" },
    { id: 110, module_id: 6, action: "EDIT_DEPARTMENT", label: "Edit Department", sort_order: 2, status: "Active" },
    { id: 111, module_id: 6, action: "DELETE_DEPARTMENT", label: "Delete Department", sort_order: 3, status: "Active" },
  );

  let access = await dashboardAccess.loadDashboardAccess(
    imports["@/lib/supabase-admin"].createSupabaseAdminClient(), "auth-id"
  );
  const React = require("react");
  imports["next/server"] = { connection: async () => {} };
  imports["next/navigation"] = {
    notFound: () => { throw new Error("not found"); },
    redirect: (path) => { throw new Error(`redirect:${path}`); },
  };
  imports["next/link"] = {
    default: ({ href, children, ...props }) => React.createElement("a", { href, ...props }, children),
  };
  imports["@/lib/require-right"] = { getDashboardAccess: async () => access };
  imports["@/components/dashboard-sidebar"] = { DashboardSidebar: () => null };
  imports["@/components/customer-list"] = {
    CustomerList: ({
      role,
      canAddCustomer,
      canEditCustomer,
      canDeleteCustomer,
      canRestoreCustomer,
    }) =>
      React.createElement(
        "section",
        {
          "data-customer-list": "true",
          "data-role": role,
          "data-can-add": String(canAddCustomer),
          "data-can-edit": String(canEditCustomer),
          "data-can-delete": String(canDeleteCustomer),
          "data-can-restore": String(canRestoreCustomer),
        },
        "Customer Management"
      ),
  };
  imports["@/components/product-list"] = {
    ProductList: ({
      role,
      canAddProduct,
      canEditProduct,
      canDeleteProduct,
      canRestoreProduct,
      canAddPrice,
      canEditPrice,
      canDeletePrice,
      canRestorePrice,
    }) =>
      React.createElement(
        "section",
        {
          "data-product-list": "true",
          "data-role": role,
          "data-can-add": String(canAddProduct),
          "data-can-edit": String(canEditProduct),
          "data-can-delete": String(canDeleteProduct),
          "data-can-restore": String(canRestoreProduct),
          "data-can-add-price": String(canAddPrice),
          "data-can-edit-price": String(canEditPrice),
          "data-can-delete-price": String(canDeletePrice),
          "data-can-restore-price": String(canRestorePrice),
        },
        "Product Management"
      ),
  };
  imports["@/components/department-list"] = {
    DepartmentList: ({
      role,
      canAddDepartment,
      canEditDepartment,
      canDeleteDepartment,
      canRestoreDepartment,
    }) =>
      React.createElement(
        "section",
        {
          "data-department-list": "true",
          "data-role": role,
          "data-can-add": String(canAddDepartment),
          "data-can-edit": String(canEditDepartment),
          "data-can-delete": String(canDeleteDepartment),
          "data-can-restore": String(canRestoreDepartment),
        },
        "Department Management"
      ),
  };
  imports["@/components/employee-list"] = {
    EmployeeList: ({ role }) =>
      React.createElement(
        "section",
        { "data-employee-list": "true", "data-role": role },
        "Employee Management"
      ),
  };
  imports["@/components/sales-list"] = {
    SalesList: ({
      role,
      canAddSale,
      canViewSaleDetail,
      canAddSaleDetail,
      canEditSaleDetail,
      canDeleteSaleDetail,
    }) =>
      React.createElement(
        "section",
        {
          "data-sales-list": "true",
          "data-role": role,
          "data-can-add": String(canAddSale),
          "data-can-view-detail": String(canViewSaleDetail),
          "data-can-add-detail": String(canAddSaleDetail),
          "data-can-edit-detail": String(canEditSaleDetail),
          "data-can-delete-detail": String(canDeleteSaleDetail),
        },
        "Sales Management"
      ),
  };
  imports["@/components/job-list"] = {
    JobList: ({
      role,
      canAddJob,
      canEditJob,
      canDeleteJob,
      canRestoreJob,
    }) =>
      React.createElement(
        "section",
        {
          "data-role": role,
          "data-can-add": String(canAddJob),
          "data-can-edit": String(canEditJob),
          "data-can-delete": String(canDeleteJob),
          "data-can-restore": String(canRestoreJob),
        },
        "Job Management"
      ),
  };
  imports["@/components/job-history-list"] = {
    JobHistoryList: ({
      role,
      canViewJobHistory,
      canAddJobHistory,
      canEditJobHistory,
      canDeleteJobHistory,
      canRestoreJobHistory,
    }) =>
      React.createElement(
        "section",
        {
          "data-job-history-list": "true",
          "data-role": role,
          "data-view": String(canViewJobHistory),
          "data-add": String(canAddJobHistory),
          "data-edit": String(canEditJobHistory),
          "data-delete": String(canDeleteJobHistory),
          "data-restore": String(canRestoreJobHistory),
        },
        "Job History Management"
      ),
  };
  imports["@/components/module-overview"] = {
    ModuleOverview: ({ title, titleId, items }) =>
      React.createElement(
        "section",
        { "data-overview-title": title, "aria-labelledby": titleId },
        React.createElement("h2", { id: titleId }, title),
        ...items.map((item) =>
          React.createElement("a", { href: item.href, key: item.href }, item.label)
        )
      ),
  };
  const page = loadRoute("app/dashboard/[module]/page.tsx", imports).default;
  for (const entry of dashboardPolicy.MODULES) {
    const html = renderToStaticMarkup(await page({ params: Promise.resolve({ module: entry.slug }) }));
    if (entry.code === "CUSTOMER") {
      assert.match(html, /data-customer-list="true"/);
      assert.match(html, /data-role="Admin"/);
      assert.match(html, /data-can-add="true"/);
      assert.match(html, /data-can-edit="true"/);
      assert.match(html, /data-can-delete="true"/);
      assert.match(html, /data-can-restore="true"/);
      assert.match(html, /Customer Management/);
      assert.doesNotMatch(html, /Module operations and reports are not implemented yet/);
      continue;
    }
    if (entry.code === "PRODUCT") {
      assert.match(html, /data-product-list="true"/);
      assert.match(html, /data-role="Admin"/);
      assert.match(html, /data-can-add="true"/);
      assert.match(html, /data-can-edit="true"/);
      assert.match(html, /data-can-delete="true"/);
      assert.match(html, /data-can-restore="true"/);
      assert.match(html, /data-can-add-price="true"/);
      assert.match(html, /data-can-edit-price="true"/);
      assert.match(html, /data-can-delete-price="true"/);
      assert.match(html, /data-can-restore-price="true"/);
      assert.match(html, /Product Management/);
      assert.doesNotMatch(html, /Module operations and reports are not implemented yet/);
      continue;
    }
    if (entry.code === "DEPARTMENT") {
      assert.match(html, /data-department-list="true"/);
      assert.match(html, /data-role="Admin"/);
      assert.match(html, /data-can-add="true"/);
      assert.match(html, /data-can-edit="true"/);
      assert.match(html, /data-can-delete="true"/);
      assert.match(html, /data-can-restore="true"/);
      assert.match(html, /Department Management/);
      assert.doesNotMatch(html, /Module operations and reports are not implemented yet/);
      continue;
    }
    if (entry.code === "HR") {
      assert.match(html, /data-overview-title="Human Resources"/);
      assert.match(html, /href="\/dashboard\/employees"/);
      assert.match(html, /href="\/dashboard\/jobs"/);
      assert.doesNotMatch(html, /Module operations and reports are not implemented yet/);
      continue;
    }
    if (entry.code === "SALES") {
      assert.match(html, /data-sales-list="true"/);
      assert.match(html, /data-role="Admin"/);
      assert.match(html, /data-can-add="false"/);
      assert.match(html, /data-can-view-detail="false"/);
      assert.match(html, /data-can-add-detail="false"/);
      assert.match(html, /data-can-edit-detail="false"/);
      assert.match(html, /data-can-delete-detail="false"/);
      assert.match(html, /Sales Management/);
      assert.doesNotMatch(html, /Module operations and reports are not implemented yet/);
      continue;
    }
    assert.match(html, new RegExp(entry.description));
    assert.match(html, new RegExp(`View ${entry.name}`));
    assert.match(html, /These are permission assignments, not available actions/);
    assert.match(html, /Module operations and reports are not implemented yet/);
    assert.match(html, /Return to Dashboard/);
  }

  data.role[0].name = "User";
  for (const right of actionRights) {
    data.user_permission = [{ user_id: 7, right_id: right.id, status: "Active" }];
    access = await dashboardAccess.loadDashboardAccess(
      imports["@/lib/supabase-admin"].createSupabaseAdminClient(), "auth-id"
    );
    const slug = right.module_id === 1 ? "customers" : "products";
    const html = renderToStaticMarkup(
      await page({ params: Promise.resolve({ module: slug }) })
    );
    assert.match(html, /data-role="User"/);
    if (slug === "customers") {
      for (const [action, attribute] of [
        ["ADD", "data-can-add"],
        ["EDIT", "data-can-edit"],
        ["DELETE", "data-can-delete"],
      ]) {
        assert.equal(
          html.includes(`${attribute}="true"`),
          right.action === action,
          `${right.label} should map only to ${attribute}`
        );
      }
      assert.match(html, /data-can-restore="false"/);
      continue;
    }

    for (const [action, attribute] of [
      ["ADD", "data-can-add"],
      ["EDIT", "data-can-edit"],
      ["DELETE", "data-can-delete"],
      ["ADD_PRICE", "data-can-add-price"],
      ["EDIT_PRICE", "data-can-edit-price"],
      ["DELETE_PRICE", "data-can-delete-price"],
    ]) {
      assert.equal(
        html.includes(`${attribute}="true"`),
        right.action === action,
        `${right.label} should map only to ${attribute}`
      );
    }
    assert.match(html, /data-can-restore="false"/);
    assert.match(html, /data-can-restore-price="false"/);
  }

  data.user_permission = [];
  access = await dashboardAccess.loadDashboardAccess(
    imports["@/lib/supabase-admin"].createSupabaseAdminClient(), "auth-id"
  );
  for (const slug of ["customers", "products"]) {
    await assert.rejects(
      () => page({ params: Promise.resolve({ module: slug }) }),
      /redirect:\/no-access/
    );
  }

  data.role[0].name = "Superadmin";
  access = await dashboardAccess.loadDashboardAccess(
    imports["@/lib/supabase-admin"].createSupabaseAdminClient(), "auth-id"
  );
  for (const slug of ["customers", "products"]) {
    const html = renderToStaticMarkup(
      await page({ params: Promise.resolve({ module: slug }) })
    );
    for (const attribute of [
      "data-can-add",
      "data-can-edit",
      "data-can-delete",
      "data-can-restore",
    ]) {
      assert.match(html, new RegExp(`${attribute}="true"`));
    }
    if (slug === "products") {
      for (const attribute of [
        "data-can-add-price",
        "data-can-edit-price",
        "data-can-delete-price",
        "data-can-restore-price",
      ]) {
        assert.match(html, new RegExp(`${attribute}="true"`));
      }
    }
  }
});

test("Superadmin implicit rights checklist is read-only", () => {
  const modules = [{ id: "1", code: "CUSTOMER", name: "Customers", rights: [
    { id: "1", code: "CUSTOMER_ADD", label: "Add customer", assigned: true },
  ] }];
  let state = 0;
  const imports = {
    react: {
      useEffect() {},
      useState(initial) {
        const index = state++;
        if (index === 0) return [{ userId: "7", status: "ready", modules }, () => {}];
        if (index === 1) return [{ userId: "7", ids: new Set(["1"]) }, () => {}];
        return [initial, () => {}];
      },
    },
    "@/lib/rights-selection.mjs": rightsSelection,
  };
  const { RightsManagement } = loadRoute("components/rights-management.tsx", imports);
  const html = renderToStaticMarkup(RightsManagement({
    userId: "7", role: "Superadmin", email: "example@example.invalid", readOnly: true, onCancel() {},
  }));
  assert.match(html, /Superadmin rights are granted implicitly/);
  assert.match(html, /<fieldset[^>]*disabled/);
  assert.match(html, /Add customer/);
  assert.doesNotMatch(html, />Save rights<|>Select all<|>Clear all</);
});

test("add-user form displays only the default User role and no password input", () => {
  const imports = { react: { useState: (initial) => [initial, () => {}] } };
  const { AdminUserProvisioningForm } = loadRoute("components/admin-user-provisioning-form.tsx", imports);
  const html = renderToStaticMarkup(AdminUserProvisioningForm({ actorRole: "Admin" }));
  assert.match(html, /<select[^>]*id="new-user-role"(?![^>]*disabled)/);
  assert.match(html, /<option value="User" selected="">User<\/option>/);
  assert.doesNotMatch(html, /type="password"|<option value="Admin"/);
  assert.ok(html.indexOf("First name") < html.indexOf("Last name"));
  assert.ok(html.indexOf("Last name") < html.indexOf("Email address"));
  assert.ok(html.indexOf("Email address") < html.indexOf(">Role<"));
});

function editUserFixture(actorRole, user, selectedRole = user.role, fetchImpl = globalThis.fetch, draftFirstName = user.firstName) {
  let index = 0;
  const state = {
    0: [user], 1: 1, 7: false, 10: { type: "edit", user },
    11: draftFirstName, 12: user.lastName, 13: selectedRole,
  };
  const imports = {
    react: {
      useEffect() {},
      useState(initial) {
        const key = index++;
        if (!(key in state)) state[key] = initial;
        return [state[key], (value) => { state[key] = typeof value === "function" ? value(state[key]) : value; }];
      },
    },
    "@/components/admin-user-provisioning-form": { AdminUserProvisioningForm: () => null },
    "@/components/rights-management": { RightsManagement: () => null },
  };
  const { UserManagement } = loadRoute("components/user-management.tsx", imports, fetchImpl);
  return { tree: UserManagement({ actorRole }), state };
}

function findElement(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

test("rights grid selects actions independently from module access", async () => {
  const modules = [{ id: "1", code: "CUSTOMER", name: "Customers", moduleAccessAssigned: false, rights: [
    { id: "1", code: "CUSTOMER_ADD", label: "Add customer", assigned: false },
    { id: "2", code: "CUSTOMER_EDIT", label: "Edit customer", assigned: false },
  ] }];
  const state = [
    { userId: "7", status: "ready", modules },
    { userId: "7", ids: new Set() }, null, false, "", false,
  ];
  let index = 0;
  const requests = [];
  let saveResponse = Response.json({ ok: true, changedCount: 2 });
  const imports = {
    react: {
      useEffect() {},
      useState() {
        const key = index++;
        return [state[key], (value) => { state[key] = typeof value === "function" ? value(state[key]) : value; }];
      },
    },
    "@/lib/rights-selection.mjs": rightsSelection,
  };
  const fetchImpl = async (_url, options) => {
    requests.push(JSON.parse(options.body));
    return saveResponse;
  };
  const { RightsManagement } = loadRoute("components/rights-management.tsx", imports, fetchImpl);
  const render = () => {
    index = 0;
    const element = RightsManagement({ userId: "7", email: "u@example.invalid", role: "User", onCancel() {} });
    return element.type(element.props);
  };
  let tree = render();
  const html = renderToStaticMarkup(tree);
  assert.match(html, /0 of 2 action rights selected; 0 module access grant\(s\) selected/);
  assert.match(html, /class="um-rights-grid"/);
  assert.match(html, /Module access permits viewing and searching/);
  assert.match(html, />Select all actions</);
  assert.match(html, />Clear all actions</);
  assert.match(html, /aria-label="Select all Customers rights"/);
  assert.match(html, /aria-label="Clear all Customers rights"/);
  findElement(
    tree,
    (element) =>
      element.type === "input" &&
      element.props["aria-label"] === "Customers module access"
  ).props.onChange({ target: { checked: true } });
  tree = render();
  assert.match(renderToStaticMarkup(tree), /0 of 2 action rights selected; 1 module access grant\(s\) selected/);
  findElement(
    tree,
    (element) =>
      element.type === "input" &&
      element.props["aria-label"] === "Customers module access"
  ).props.onChange({ target: { checked: false } });
  tree = render();
  findElement(tree, (element) => element.type === "button" && element.props.children === "Select all actions").props.onClick();
  tree = render();
  assert.match(renderToStaticMarkup(tree), /2 of 2 action rights selected/);
  assert.match(renderToStaticMarkup(tree), /0 module access grant\(s\) selected/);
  findElement(
    tree,
    (element) =>
      element.type === "input" &&
      element.props["aria-label"] === "Customers module access"
  ).props.onChange({ target: { checked: true } });
  tree = render();
  assert.match(renderToStaticMarkup(tree), /2 of 2 action rights selected; 1 module access grant\(s\) selected/);
  findElement(tree, (element) => element.type === "button" && element.props["aria-label"] === "Clear all Customers rights").props.onClick();
  tree = render();
  assert.match(renderToStaticMarkup(tree), /0 of 2 action rights selected; 1 module access grant\(s\) selected/);
  findElement(tree, (element) => element.type === "button" && element.props["aria-label"] === "Select all Customers rights").props.onClick();
  tree = render();
  findElement(
    tree,
    (element) =>
      element.type === "input" &&
      element.props["aria-label"] === "Customers module access"
  ).props.onChange({ target: { checked: true } });
  tree = render();
  await findElement(tree, (element) => element.type === "button" && element.props.children === "Save rights").props.onClick();
  tree = render();
  assert.match(renderToStaticMarkup(tree), /class="msg ok" role="status"/);
  assert.deepEqual(requests, [{ rightIds: ["1", "2"], moduleIds: ["1"] }]);

  saveResponse = Response.json({ error: "Permission update rejected." }, { status: 403 });
  findElement(tree, (element) => element.type === "button" && element.props.children === "Clear all actions").props.onClick();
  tree = render();
  await findElement(tree, (element) => element.type === "button" && element.props.children === "Save rights").props.onClick();
  tree = render();
  const errorMessage = findElement(tree, (element) => element.type === "p" && element.props.children === "Permission update rejected.");
  assert.ok(errorMessage);
  assert.equal(errorMessage.props.className, "msg");
  assert.deepEqual(requests, [
    { rightIds: ["1", "2"], moduleIds: ["1"] },
    { rightIds: [], moduleIds: ["1"] },
  ]);
});

test("edit-user fields follow the authorized role and status presentation", () => {
  const user = { id: "7", firstName: "First", lastName: "Last", email: "user@example.invalid", role: "User", status: "Active", createdAt: null };
  for (const actor of ["Admin", "Superadmin"]) {
    const html = renderToStaticMarkup(editUserFixture(actor, user).tree);
    const labels = ["Last Name", "First Name", "Email", "Role", "Status"];
    const modal = html.slice(html.indexOf('aria-modal="true"'));
    let position = -1;
    for (const label of labels) {
      position = modal.indexOf(`>${label}</label>`, position + 1);
      assert.notEqual(position, -1, label);
    }
    assert.match(modal, /id="um-email"[^>]*readOnly=""[^>]*value="user@example.invalid"/i);
    assert.match(modal, /id="um-edit-status"[^>]*readOnly=""[^>]*value="Active"/i);
    const roleSelect = modal.match(/<select[^>]*id="um-edit-role"[\s\S]*?<\/select>/)[0];
    assert.match(roleSelect, /value="User" selected=""/);
    if (actor === "Admin") {
      assert.doesNotMatch(roleSelect, /disabled=""/);
      assert.doesNotMatch(roleSelect, /value="Admin"|value="Superadmin"/);
    } else {
      assert.match(roleSelect, /value="Admin"/);
      assert.match(roleSelect, /<option value="Superadmin">Superadmin<\/option>/);
    }
  }
  const superadmin = { ...user, role: "Superadmin" };
  const html = renderToStaticMarkup(editUserFixture("Superadmin", superadmin).tree);
  const roleSelect = html.match(/<select[^>]*id="um-edit-role"[\s\S]*?<\/select>/)[0];
  assert.doesNotMatch(roleSelect, /disabled=""/);
  assert.match(roleSelect, /value="Superadmin" selected=""/);
});

test("edit-user saves role through the existing endpoint and reports partial failure", async () => {
  const user = { id: "7", firstName: "First", lastName: "Last", email: "user@example.invalid", role: "User", status: "Active", createdAt: null };
  const calls = [];
  const fetchImpl = async (_url, options) => {
    calls.push(JSON.parse(options.body));
    return calls.length === 1
      ? Response.json({ ok: true })
      : Response.json({ error: "Role update failed." }, { status: 409 });
  };
  const oldWindow = globalThis.window;
  globalThis.window = { confirm: () => true };
  try {
    const { tree, state } = editUserFixture("Superadmin", user, "Superadmin", fetchImpl, "Edited");
    const form = findElement(tree, (element) => element.type === "form" && element.props.className === "um-edit-form");
    await form.props.onSubmit({ preventDefault() {} });
    assert.deepEqual(calls, [{ firstName: "Edited", lastName: "Last" }, { role: "Superadmin" }]);
    assert.match(state[8], /Name saved, but the role was not changed/);
    assert.equal(state[10].user.firstName, "Edited");
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});

test("a failed role-only change sends no profile request", async () => {
  const user = { id: "7", firstName: "First", lastName: "Last", email: "user@example.invalid", role: "User", status: "Active", createdAt: null };
  const calls = [];
  const oldWindow = globalThis.window;
  globalThis.window = { confirm: () => true };
  try {
    const { tree, state } = editUserFixture("Superadmin", user, "Admin", async (_url, options) => {
      calls.push(JSON.parse(options.body));
      return Response.json({ error: "Not allowed" }, { status: 403 });
    });
    await findElement(tree, (element) => element.type === "form" && element.props.className === "um-edit-form")
      .props.onSubmit({ preventDefault() {} });
    assert.deepEqual(calls, [{ role: "Admin" }]);
    assert.match(state[8], /Not allowed/);
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});

test("role-only Superadmin demotion does not send a follow-up profile request", async () => {
  const user = { id: "7", firstName: "First", lastName: "Last", email: "user@example.invalid", role: "Superadmin", status: "Active", createdAt: null };
  const calls = [];
  const oldWindow = globalThis.window;
  globalThis.window = { confirm: () => true };
  try {
    const { tree } = editUserFixture("Superadmin", user, "User", async (_url, options) => {
      calls.push(JSON.parse(options.body));
      return Response.json({ ok: true });
    });
    await findElement(tree, (element) => element.type === "form" && element.props.className === "um-edit-form")
      .props.onSubmit({ preventDefault() {} });
    assert.deepEqual(calls, [{ role: "User" }]);
  } finally {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
  }
});

test("dashboard shows only authorized shortcuts and no longer renders User Management panels", async () => {
  const expectations = [
    ["Admin", true, true],
    ["User", true, false],
    ["Superadmin", true, true],
  ];
  const React = require("react");
  for (const [role, hasGrant, canManageUsers] of expectations) {
    const { imports, data } = fixture({ role, hasGrant });
    data.module = dashboardPolicy.MODULES.map((module, index) => ({
      id: index + 1, code: module.code, status: "Active",
    }));
    data.rights = dashboardPolicy.MODULES.map((module, index) => ({
      id: index + 1, module_id: index + 1, action: "ADD",
      label: `Add ${module.name}`, sort_order: 1, status: "Active",
    }));
    const reportsModuleId =
      dashboardPolicy.MODULES.findIndex((module) => module.code === "REPORTS") + 1;
    const hrModuleId =
      dashboardPolicy.MODULES.findIndex((module) => module.code === "HR") + 1;
    data.rights.push(
      ...dashboardPolicy.REPORTS.map((report, index) => ({
        id: 100 + index,
        module_id: reportsModuleId,
        action: report.action,
        label: report.name,
        sort_order: index + 1,
        status: "Active",
      })),
      {
        id: 110,
        module_id: hrModuleId,
        action: "VIEW_JOB_HISTORY",
        label: "View Job History",
        sort_order: 10,
        status: "Active",
      }
    );
    data.user_permission = hasGrant
      ? [{ user_id: 7, right_id: 1, status: "Active" }]
      : [];
    const access = await dashboardAccess.loadDashboardAccess(
      imports["@/lib/supabase-admin"].createSupabaseAdminClient(), "auth-id"
    );
    const businessTables = [];
    const admin = { from(table) { businessTables.push(table); throw new Error("Dashboard must not query business tables"); } };
    imports["next/server"] = { connection: async () => {} };
    imports["next/navigation"] = { redirect: (path) => { throw new Error(`redirect:${path}`); } };
    imports["next/link"] = {
      default: ({ href, children, ...props }) => React.createElement("a", { href, ...props }, children),
    };
    imports["@/lib/require-right"] = { getDashboardAccess: async () => ({ ...access, admin }) };
    imports["@/components/dashboard-sidebar"] = { DashboardSidebar: () => null };
    const html = renderToStaticMarkup(await loadRoute("app/dashboard/page.tsx", imports).default());
    assert.match(html, /Welcome to Dashboard/);
    assert.match(html, /class="dashboard-quick-actions"/);
    assert.match(html, /class="dashboard-tile-icon"/);
    assert.doesNotMatch(html, /Open module/);
    for (const entry of dashboardPolicy.MODULES) {
      assert.equal(
        html.includes(`href="/dashboard/${entry.slug}"`),
        entry.code !== "DEPARTMENT" &&
          (role !== "User" || entry.code === "CUSTOMER"),
        `${role} ${entry.code} shortcut`
      );
    }
    assert.equal(html.includes('href="/dashboard/users"'), canManageUsers);
    assert.doesNotMatch(html, /Manage users/);
    assert.doesNotMatch(html, /Pending Approvals|Edit User|<table|No access/);
    assert.deepEqual(businessTables, [], role);
  }
});

test("Dashboard shows the Human Resources parent for module-only HR access", async () => {
  const { imports, data } = fixture({
    hasGrant: false,
    includeHR: true,
    includeDepartment: true,
    moduleGrants: ["HR"],
  });
  data.module = dashboardPolicy.MODULES.map((module, index) => ({
    id: index + 1,
    code: module.code,
    status: "Active",
  }));
  data.rights = dashboardPolicy.MODULES.map((module, index) => ({
    id: index + 1,
    module_id: index + 1,
    action: "ADD",
    label: `Add ${module.name}`,
    sort_order: 1,
    status: "Active",
  }));
  data.user_permission = [];
  data.user_module_access = [
    { user_id: 7, module_id: 3, status: "Active" },
  ];

  const access = await dashboardAccess.loadDashboardAccess(
    imports["@/lib/supabase-admin"].createSupabaseAdminClient(),
    "auth-id"
  );
  imports["next/server"] = { connection: async () => {} };
  imports["next/navigation"] = {
    redirect: (path) => { throw new Error(`redirect:${path}`); },
  };
  imports["next/link"] = {
    default: ({ href, children, ...props }) =>
      require("react").createElement("a", { href, ...props }, children),
  };
  imports["@/lib/require-right"] = {
    getDashboardAccess: async () => access,
  };
  imports["@/components/dashboard-sidebar"] = { DashboardSidebar: () => null };

  const html = renderToStaticMarkup(
    await loadRoute("app/dashboard/page.tsx", imports).default()
  );
  assert.match(html, /href="\/dashboard\/human-resources"/);
  assert.doesNotMatch(html, /href="\/dashboard\/departments"/);
});

test("user management and approval routes authorize before invoking business logic", async (t) => {
  const routes = [
    ["users GET", "app/api/admin/users/route.ts", "GET", "/api/admin/users", undefined, "list", 200],
    ["users POST", "app/api/admin/users/route.ts", "POST", "/api/admin/users", { firstName: "Test", lastName: "User", email: "test@example.invalid" }, "provision", 201],
    ["user PATCH", "app/api/admin/users/[id]/route.ts", "PATCH", "/api/admin/users/2", { isBlocked: true }, "update", 200],
    ["rights GET", "app/api/admin/users/[id]/rights/route.ts", "GET", "/api/admin/users/2/rights", undefined, "rights", 200],
    ["rights POST", "app/api/admin/users/[id]/rights/route.ts", "POST", "/api/admin/users/2/rights", { rightIds: ["1"], moduleIds: [] }, "saveRights", 200],
    ["approvals GET", "app/api/admin/approvals/route.ts", "GET", "/api/admin/approvals", undefined, "approvals", 200],
    ["approval notifications GET", "app/api/admin/approvals/notifications/route.ts", "GET", "/api/admin/approvals/notifications", undefined, "notificationList", 200],
    ["approval PATCH", "app/api/admin/approvals/[id]/route.ts", "PATCH", "/api/admin/approvals/2", { action: "approve" }, "decide", 200],
    ["approval rejection PATCH", "app/api/admin/approvals/[id]/route.ts", "PATCH", "/api/admin/approvals/2", { action: "reject" }, "decide", 200],
    ["approval notification retry", "app/api/admin/approvals/notifications/route.ts", "POST", "/api/admin/approvals/notifications", { eventId: "371ce88b-35f6-4bbc-a174-e6c29cfedd44" }, "dispatch", 200],
  ];
  for (const [label, file, method, path, body, call, success] of routes) {
    await t.test(label, async () => {
      const cases = [
        [{ signedIn: false }, 401],
        [{ role: "User" }, 403],
        [{ role: "Admin", mustChangePassword: true }, 403],
        [{ role: "Superadmin", mustChangePassword: true }, 403],
        [{ role: "Admin", status: "Inactive" }, 403],
        [{ role: "Admin", approval: "Pending" }, 403],
        [{ role: "Admin", approval: "Rejected" }, 403],
        [{ role: "Admin", blocked: true }, 403],
        [{ role: "Admin" }, label.startsWith("approval notification") ? 403 : success],
        [{ role: "Superadmin" }, success],
      ];
      for (const [options, expected] of cases) {
        const { imports, calls } = fixture(options);
        const route = loadRoute(file, imports);
        const response = await route[method](request(path, method, body), { params: Promise.resolve({ id: "2" }) });
        assert.equal(response.status, expected, JSON.stringify(options));
        if (expected === success && call) {
          assert.deepEqual(
            calls,
            label === "approval PATCH" || label === "approval rejection PATCH"
              ? ["decide", "dispatch"]
              : [call]
          );
        }
        else assert.deepEqual(calls, []);
      }
    });
  }
});

test("pending account searches remain Superadmin-only while approval lists allow administrators", async () => {
  for (const role of ["User", "Admin", "Superadmin"]) {
    const { imports, calls } = fixture({ role });
    const pending = { id: "2", email: "pending@example.invalid", status: "Pending" };
    imports["@/lib/user-management.mjs"].listManagedUsers = async (_admin, actorRole) => {
      calls.push("list");
      return actorRole === "Superadmin"
        ? { status: "ok", users: [pending], total: 1, page: 1, pageSize: 25 }
        : { status: "forbidden" };
    };
    imports["@/lib/user-management.mjs"].listPendingUserApprovals = async () => {
      calls.push("approvals");
      return { status: "ok", approvals: [pending] };
    };
    for (const [file, path, call] of [
      ["app/api/admin/users/route.ts", "/api/admin/users?status=Pending&search=pending", "list"],
      ["app/api/admin/approvals/route.ts", "/api/admin/approvals", "approvals"],
    ]) {
      const { GET } = loadRoute(file, imports);
      const response = await GET(request(path));
      const body = await response.text();
      if (role === "Superadmin" || (role === "Admin" && call === "approvals")) {
        assert.equal(response.status, 200);
        assert.match(body, /pending@example\.invalid/);
        assert.match(response.headers.get("cache-control"), /no-store/);
        assert.ok(calls.includes(call));
      } else {
        assert.equal(response.status, 403);
        assert.doesNotMatch(body, /pending@example\.invalid/);
        if (role === "Admin" && call === "list") assert.deepEqual(calls, ["list"]);
        else if (role === "User") assert.deepEqual(calls, []);
      }
    }
  }
});

test("server pages render user management and approvals for administrators", async () => {
  const management = () => null;
  const sidebar = () => null;
  const approvalPanel = () => null;
  const notificationRetryPanel = () => null;
  const imports = {
    "next/server": { connection: async () => {} },
    "next/navigation": { redirect: (path) => { throw new Error(`redirect:${path}`); } },
    "next/link": { default: () => null },
    "@/components/dashboard-sidebar": { DashboardSidebar: sidebar },
    "@/components/user-management": { UserManagement: management },
    "@/components/superadmin-approval-panel": { SuperadminApprovalPanel: approvalPanel },
    "@/components/superadmin-notification-retry-panel": {
      SuperadminNotificationRetryPanel: notificationRetryPanel,
    },
    "@/lib/dashboard-policy.mjs": {
      MODULES: [],
      getDashboardSidebarAccess: (access) => access,
      getAccessibleReports: () => [],
      getAccessibleHRSubmodules: () => [],
      hasModuleAccess: () => false,
      hasRight: () => false,
    },
  };
  function contains(node, type) {
    if (!node || typeof node !== "object") return false;
    if (node.type === type) return true;
    const children = node.props?.children;
    return Array.isArray(children)
      ? children.some((child) => contains(child, type))
      : contains(children, type);
  }
  for (const role of ["User", "Admin", "Superadmin"]) {
    imports["@/lib/require-right"] = {
      getDashboardAccess: async () => ({ status: "ok", role, admin: {} }),
    };
    const userPage = loadRoute("app/dashboard/users/page.tsx", imports).default;
    const dashboard = loadRoute("app/dashboard/page.tsx", imports).default;
    if (role !== "User") {
      const page = await userPage();
      assert.equal(contains(page, management), true);
      assert.equal(contains(page, approvalPanel), true);
      assert.equal(contains(page, notificationRetryPanel), role === "Superadmin");
      function find(node, type) {
        if (!node || typeof node !== "object") return null;
        if (node.type === type) return node;
        const children = node.props?.children;
        for (const child of Array.isArray(children) ? children : [children]) {
          const found = find(child, type);
          if (found) return found;
        }
        return null;
      }
      assert.deepEqual(find(page, approvalPanel).props, {});
      if (role === "Superadmin") {
        assert.deepEqual(find(page, notificationRetryPanel).props, {});
      }
    } else {
      await assert.rejects(userPage(), /redirect:\/no-access/);
    }
    assert.equal(contains(await dashboard(), management), false);
  }
});

test("Superadmin resend panel only lists retryable approved setup emails and confirms before sending", async () => {
  const states = [];
  const effects = [];
  const requests = [];
  let index = 0;
  const imports = {
    react: {
      useState(initial) {
        const current = index++;
        if (!(current in states)) states[current] = initial;
        return [states[current], (value) => {
          states[current] = typeof value === "function" ? value(states[current]) : value;
        }];
      },
      useEffect(effect) { effects.push(effect); },
    },
  };
  const notifications = [
    {
      eventId: "11111111-1111-4111-8111-111111111111",
      eventType: "registration_approved",
      firstName: "Expired",
      email: "expired@example.invalid",
      status: "sent",
      attempts: 1,
      canRetry: true,
    },
    {
      eventId: "22222222-2222-4222-8222-222222222222",
      eventType: "registration_approved",
      firstName: "Current",
      email: "current@example.invalid",
      status: "sent",
      attempts: 1,
      canRetry: false,
    },
    {
      eventId: "33333333-3333-4333-8333-333333333333",
      eventType: "registration_rejected",
      firstName: "Rejected",
      email: "rejected@example.invalid",
      status: "retryable",
      attempts: 1,
      canRetry: true,
    },
  ];
  const fetchImpl = async (url, options = {}) => {
    requests.push({ url, method: options.method ?? "GET", body: options.body });
    return options.method === "POST"
      ? { ok: true, status: 200, json: async () => ({ status: "sent" }) }
      : { ok: true, status: 200, json: async () => ({ notifications }) };
  };
  const { SuperadminNotificationRetryPanel } = loadRoute(
    "components/superadmin-notification-retry-panel.tsx",
    imports,
    fetchImpl
  );
  const render = () => {
    index = 0;
    effects.length = 0;
    return SuperadminNotificationRetryPanel();
  };
  const previousWindow = globalThis.window;
  let confirmation = "";
  let confirmResend = true;
  globalThis.window = {
    confirm: (message) => {
      confirmation = message;
      return confirmResend;
    },
  };

  try {
    render();
    effects[0]();
    await new Promise(setImmediate);
    const panel = render();
    const html = renderToStaticMarkup(panel);
    assert.match(html, /expired@example\.invalid/);
    assert.match(html, /Setup link expired/);
    assert.doesNotMatch(html, /current@example\.invalid|rejected@example\.invalid/);
    assert.equal((html.match(/aria-label="Resend setup link to/g) ?? []).length, 1);

    const resend = findElement(panel, (node) =>
      node.type === "button" && node.props.children === "Resend setup link"
    );
    await resend.props.onClick();
    await new Promise(setImmediate);

    assert.match(confirmation, /expired@example\.invalid/);
    assert.deepEqual(requests, [
      {
        url: "/api/admin/approvals/notifications",
        method: "GET",
        body: undefined,
      },
      {
        url: "/api/admin/approvals/notifications",
        method: "POST",
        body: JSON.stringify({ eventId: notifications[0].eventId }),
      },
    ]);
    assert.match(renderToStaticMarkup(render()), /accepted for delivery/);

    confirmResend = false;
    await resend.props.onClick();
    assert.equal(requests.length, 2, "cancelling confirmation must not resend");
  } finally {
    globalThis.window = previousWindow;
  }
});

test("approval panel never loads or renders email monitoring for Admins or Superadmins", async () => {
  for (const actorRole of ["Admin", "Superadmin"]) {
    const states = [];
    const effects = [];
    const requests = [];
    let index = 0;
    const imports = {
      react: {
        useState(initial) {
          const current = index++;
          if (!(current in states)) states[current] = initial;
          return [states[current], (value) => {
            states[current] = typeof value === "function" ? value(states[current]) : value;
          }];
        },
        useEffect(effect) { effects.push(effect); },
      },
    };
    const fetchImpl = async (path, options = {}) => {
      requests.push({ path, method: options.method ?? "GET" });
      if (path === "/api/admin/approvals") {
        return { ok: true, json: async () => ({ approvals: [{
          id: "2", firstName: "Pending", lastName: "User",
          email: "pending@example.invalid", emailVerified: true,
          isBlocked: false, role: "User",
        }] }) };
      }
      throw new Error(`Unexpected request: ${path}`);
    };
    const { SuperadminApprovalPanel } = loadRoute(
      "components/superadmin-approval-panel.tsx", imports, fetchImpl
    );
    function render() {
      index = 0;
      effects.length = 0;
      return SuperadminApprovalPanel();
    }
    render();
    const cleanup = effects[0]();
    await new Promise(setImmediate);
    const panel = render();
    const html = renderToStaticMarkup(panel);
    assert.match(html, /Pending approvals/);
    assert.match(html, /pending@example\.invalid/);
    assert.match(html, /<table class="um-table um-approval-table">/);
    assert.match(html, />Approve</);
    assert.match(html, /Reject \/ Decline/);
    assert.equal(findElement(panel, (node) =>
      node.type === "button" && node.props.children === "Approve"
    ).props.disabled, false);
    assert.deepEqual(requests, [{
      path: "/api/admin/approvals",
      method: "GET",
    }], `${actorRole} should only load pending approvals`);
    assert.doesNotMatch(
      html,
      /Registration email delivery|email delivery status|Retry email|outbox|queued for automatic delivery/i
    );
    cleanup();
  }
});

test("approval panel permits decisions for unverified pending users", async () => {
  const states = [];
  const effects = [];
  let index = 0;
  const imports = {
    react: {
      useState(initial) {
        const current = index++;
        if (!(current in states)) states[current] = initial;
        return [states[current], (value) => {
          states[current] = typeof value === "function" ? value(states[current]) : value;
        }];
      },
      useEffect(effect) { effects.push(effect); },
    },
  };
  const { SuperadminApprovalPanel } = loadRoute(
    "components/superadmin-approval-panel.tsx",
    imports,
    async () => ({
      ok: true,
      json: async () => ({ approvals: [{
        id: "2",
        firstName: "Pending",
        lastName: "User",
        email: "pending@example.invalid",
        emailVerified: false,
        isBlocked: false,
        role: "User",
      }] }),
    })
  );
  const render = () => {
    index = 0;
    effects.length = 0;
    return SuperadminApprovalPanel();
  };

  render();
  effects[0]();
  await new Promise(setImmediate);
  const panel = render();
  const html = renderToStaticMarkup(panel);
  assert.doesNotMatch(html, /Email not yet verified/);
  assert.match(html, /pending@example\.invalid/);
  assert.equal(findElement(panel, (node) =>
    node.type === "button" && node.props.children === "Approve"
  ).props.disabled, false);
  assert.equal(findElement(panel, (node) =>
    node.type === "button" && node.props.children === "Reject \/ Decline"
  ).props.disabled, false);
});

function approvalPanelHarness(fetchImpl) {
  const states = [];
  const effects = [];
  let index = 0;
  const imports = {
    react: {
      useState(initial) {
        const current = index++;
        if (!(current in states)) states[current] = initial;
        return [states[current], (value) => {
          states[current] = typeof value === "function" ? value(states[current]) : value;
        }];
      },
      useEffect(effect) { effects.push(effect); },
    },
  };
  const { SuperadminApprovalPanel } = loadRoute(
    "components/superadmin-approval-panel.tsx",
    imports,
    fetchImpl
  );
  return {
    render() {
      index = 0;
      effects.length = 0;
      return SuperadminApprovalPanel();
    },
    load: async () => {
      effects[0]();
      await new Promise(setImmediate);
    },
  };
}

const pendingRow = {
  id: "12", firstName: "Pending", lastName: "User", email: "pending@example.invalid",
  emailVerified: true, isBlocked: false, role: "User",
};

for (const [label, buttonText] of [["approval", "Approve"], ["rejection", "Reject \/ Decline"]]) {
  test(`failed ${label} keeps the pending table and shows an action-specific error`, async () => {
    const previousWindow = globalThis.window;
    globalThis.window = { confirm: () => true };
    try {
      const harness = approvalPanelHarness(async (url, options) =>
        options?.method === "PATCH"
          ? { ok: false, json: async () => ({ error: "Unable to update this registration. Please try again." }) }
          : { ok: true, json: async () => ({ approvals: [pendingRow] }) }
      );
      harness.render();
      await harness.load();
      const button = findElement(harness.render(), (node) =>
        node.type === "button" && node.props.children === buttonText
      );
      await button.props.onClick();
      await new Promise(setImmediate);
      const html = renderToStaticMarkup(harness.render());
      assert.match(html, /Unable to update this registration/);
      assert.match(html, /<table/);
      assert.match(html, /1 pending/);
      assert.doesNotMatch(html, /Pending registrations are unavailable/);
    } finally {
      globalThis.window = previousWindow;
    }
  });
}

test("list-loading failure still shows the unavailable state, not an action error", async () => {
  const harness = approvalPanelHarness(async () => ({
    ok: false,
    json: async () => ({ error: "Unable to load pending registrations." }),
  }));
  harness.render();
  await harness.load();
  const html = renderToStaticMarkup(harness.render());
  assert.match(html, /Unable to load pending registrations\./);
  assert.match(html, /Pending registrations are unavailable/);
  assert.doesNotMatch(html, /<table/);
});

test("approval route logs only safe database diagnostics on failure", async () => {
  const { imports } = fixture({ role: "Superadmin" });
  imports["@/lib/user-management.mjs"].decideUserApproval = async () => ({
    status: "unavailable",
    code: "23505",
    diagnostics: {
      constraint: "approval_setup_token_app_user_id_key",
      message: 'duplicate key value violates unique constraint "approval_setup_token_app_user_id_key"',
    },
  });
  const { PATCH } = loadRoute("app/api/admin/approvals/[id]/route.ts", imports);
  const logged = [];
  const original = console.error;
  console.error = (...args) => logged.push(args);
  let response;
  try {
    response = await PATCH(
      request("/api/admin/approvals/12", "PATCH", { action: "approve" }),
      { params: Promise.resolve({ id: "12" }) }
    );
  } finally {
    console.error = original;
  }
  assert.equal(response.status, 503);
  assert.deepEqual(logged[0][1], {
    code: "23505",
    action: "approve",
    constraint: "approval_setup_token_app_user_id_key",
    message: 'duplicate key value violates unique constraint "approval_setup_token_app_user_id_key"',
  });
});

test("failed approval does not dispatch an approval notification", async () => {
  const { imports, calls } = fixture({ role: "Superadmin" });
  imports["@/lib/user-management.mjs"].decideUserApproval = async () => {
    calls.push("decide");
    return { status: "conflict" };
  };
  const { PATCH: approve } = loadRoute(
    "app/api/admin/approvals/[id]/route.ts",
    imports
  );
  const response = await approve(
    request("/api/admin/approvals/2", "PATCH", { action: "approve" }),
    { params: Promise.resolve({ id: "2" }) }
  );
  assert.equal(response.status, 409);
  assert.deepEqual(calls, ["decide"]);
});

test("direct rights APIs enforce the full actor and target matrix", async () => {
  for (const actor of ["User", "Admin", "Superadmin"]) {
    for (const target of ["User", "Admin", "Superadmin"]) {
      for (const method of ["GET", "POST"]) {
        const { imports, data } = fixture({ role: actor });
        data.app_user.push({
          id: "2", role_id: 2, status: "Active", is_blocked: false,
          approval_status: "Approved", auth_user_id: "target-auth",
        });

        data.role.push({ id: 2, name: target, status: "Active" });
        if (actor === "Admin" && target !== "User") {
          data.role.push({ id: 3, name: "User", status: "Active" });
        }
        data.module = [];
        data.rights = [];
        const admin = imports["@/lib/supabase-admin"].createSupabaseAdminClient();
        let writes = 0;
        admin.rpc = async (name) => {
          assert.equal(name, "manage_user_access_managed_roles");
          writes++;
          return { data: 1, error: null };
        };
        imports["@/lib/rights-management.mjs"] = rightsRead;
        imports["@/lib/rights-management-write.mjs"] = rightsWrite;
        const route = loadRoute("app/api/admin/users/[id]/rights/route.ts", imports);
        const response = await route[method](
          request("/api/admin/users/2/rights", method, method === "POST" ? { rightIds: ["1"], moduleIds: [] } : undefined),
          { params: Promise.resolve({ id: "2" }) }
        );
        const allowed = (actor === "Superadmin" && (["User", "Admin"].includes(target) || (target === "Superadmin" && method === "GET"))) ||
          (actor === "Admin" && target === "User");
        assert.equal(response.status, allowed ? 200 : actor === "Admin" ? 404 : 403, `${actor} -> ${target} ${method}`);
        assert.equal(writes, allowed && method === "POST" ? 1 : 0);
      }
    }
  }
});

test("Admin provisioning response does not expose a pending account or temporary password", async () => {
  const { imports } = fixture({ role: "Admin" });
  const { POST } = loadRoute("app/api/admin/users/route.ts", imports);
  const response = await POST(request("/api/admin/users", "POST", {
    firstName: "Test", lastName: "User", email: "test@example.invalid",
  }));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { ok: true });
});

test("account list renders the permitted actions for each role", () => {
  const users = ["Superadmin", "Admin", "User"].map((role, index) => ({
    id: String(index + 1), firstName: role, lastName: "Account",
    email: `${role.toLowerCase()}@example.invalid`, role, status: "Active", createdAt: null,
  }));
  for (const actorRole of ["Admin", "Superadmin"]) {
    let stateIndex = 0;
    const displayed = actorRole === "Admin" ? users.slice(1) : users;
    const imports = {
      react: {
        useEffect() {},
        useState(initial) {
          const index = stateIndex++;
          return [index === 0 ? displayed : index === 1 ? displayed.length : index === 7 ? false : initial, () => {}];
        },
      },
      "@/components/admin-user-provisioning-form": { AdminUserProvisioningForm: () => null },
      "@/components/rights-management": { RightsManagement: () => null },
    };
    const { UserManagement } = loadRoute("components/user-management.tsx", imports);
    const html = renderToStaticMarkup(UserManagement({ actorRole, children: "Pending approvals panel" }));
    assert.ok(html.indexOf(">Add User</button>") < html.indexOf("Pending approvals panel"));
    assert.ok(html.indexOf("Pending approvals panel") < html.indexOf("User directory"));
    assert.ok(html.indexOf("User directory") < html.indexOf('type="search"'));
    assert.doesNotMatch(html, /Promote to Admin|Demote to User/);
    const rows = [...html.matchAll(/<tr>(.*?)<\/tr>/g)].map((match) => match[1]);
    const adminRow = rows.find((row) => row.includes(">admin@example.invalid<"));
    const userRow = rows.find((row) => row.includes("user@example.invalid"));
    assert.ok(adminRow && userRow);
    assert.doesNotMatch(adminRow, />Rights</);
    assert.match(userRow, />Rights</);
    assert.match(userRow, />Edit</);
    assert.match(userRow, />Block</);
    assert.ok(userRow.indexOf(">Block</button>") < userRow.indexOf(">Rights</button>"));
    assert.ok(userRow.indexOf(">Rights</button>") < userRow.indexOf(">Edit</button>"));
    if (actorRole === "Admin") {
      assert.match(adminRow, /—/);
      assert.doesNotMatch(adminRow, /<button/);
      assert.doesNotMatch(html, /superadmin@example\.invalid/);
      assert.doesNotMatch(html, /value="Pending"/);
    } else {
      const superadminRow = rows.find((row) => row.includes("superadmin@example.invalid"));
      assert.ok(superadminRow);
      assert.doesNotMatch(superadminRow, />Rights</);
      assert.match(superadminRow, />Edit</);
      assert.match(adminRow, />Edit</);
    }
  }
});

test("sidebar exposes administrative links only to their authorized roles", () => {
  const React = require("react");
  const imports = {
    "next/link": { default: ({ href, children }) => React.createElement("a", { href }, children) },
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": {
      MODULES: [],
      getAccessibleReports: () => [],
      getAccessibleHRSubmodules: () => [],
      hasModuleAccess: () => false,
    },
  };
  const { DashboardSidebar } = loadRoute("components/dashboard-sidebar.tsx", imports);
  for (const role of ["User", "Admin", "Superadmin"]) {
    const html = renderToStaticMarkup(DashboardSidebar({
      access: {
        role,
        firstName: role,
        lastName: "Account",
        catalogue: [],
        grants: [],
      },
      active: "/dashboard",
    }));
    assert.equal(html.includes("User Management"), role !== "User");
    assert.equal(html.includes(">Audit Log</a>"), role === "Superadmin");
    assert.match(html, new RegExp(`<strong>${role} Account</strong>`));
    assert.match(html, new RegExp(`<small>${role}</small>`));
  }
});

test("sidebar falls back only when both saved name fields are unavailable", () => {
  const React = require("react");
  const imports = {
    "next/link": { default: ({ href, children }) => React.createElement("a", { href }, children) },
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": {
      MODULES: [],
      getAccessibleReports: () => [],
      getAccessibleHRSubmodules: () => [],
      hasModuleAccess: () => false,
    },
  };
  const { DashboardSidebar } = loadRoute("components/dashboard-sidebar.tsx", imports);
  const render = (firstName, lastName) => renderToStaticMarkup(DashboardSidebar({
    access: { role: "User", firstName, lastName, catalogue: [], grants: [] },
    active: "/dashboard",
  }));

  assert.match(render("  Ada ", " Lovelace  "), /<strong>Ada Lovelace<\/strong>/);
  assert.match(render(null, "Lovelace"), /<strong>Lovelace<\/strong>/);
  assert.match(render(null, null), /<strong>Hope, Inc\. Account<\/strong>/);
});

test("Admin sidebar shows all module entries without explicit grants", () => {
  const React = require("react");
  const imports = {
    "next/link": {
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
  };
  const { DashboardSidebar } = loadRoute("components/dashboard-sidebar.tsx", imports);
  const catalogue = dashboardPolicy.MODULES.map((module, index) => ({
    id: String(index),
    module: module.code,
    action: "VIEW",
  })).concat(
    dashboardPolicy.REPORTS.map((report) => ({
      id: report.slug,
      module: "REPORTS",
      action: report.action,
    })),
    [{ id: "job-history-view", module: "HR", action: "VIEW_JOB_HISTORY" }]
  );
  const access = { role: "Admin", catalogue, grants: [], moduleGrants: [] };
  const renderSidebar = (active) =>
    renderToStaticMarkup(DashboardSidebar({ access, active }));
  const html = renderSidebar("/dashboard");
  const nav = html.match(/<nav[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert.ok(nav);
  assert.match(nav, /<a[^>]*href="\/dashboard"[^>]*>Dashboard<\/a>/);
  assert.match(nav, /<summary class="um-side-link um-side-group-summary">Human Resources<\/summary>/);
  assert.match(nav, /<summary class="um-side-link um-side-group-summary">Report<\/summary>/);
  assert.match(nav, /href="\/dashboard\/human-resources"[^>]*>Overview<\/a>/);
  assert.match(nav, /href="\/dashboard\/reports"[^>]*>Overview<\/a>/);
  const reportGroupStart = nav.indexOf(
    '<summary class="um-side-link um-side-group-summary">Report</summary>'
  );
  const reportOverview = nav.indexOf('href="/dashboard/reports"', reportGroupStart);
  const reportSubnav = nav.indexOf('class="um-side-subnav"', reportGroupStart);
  assert.ok(reportOverview > reportGroupStart);
  assert.ok(reportSubnav > reportOverview);
  assert.match(nav.slice(reportOverview, reportSubnav), />Overview<\/a>/);

  const openGroups = (active) => {
    const activeNav = renderSidebar(active).match(/<nav[^>]*>([\s\S]*?)<\/nav>/)?.[1];
    return Array.from(activeNav.matchAll(/<details class="um-side-group"([^>]*)>/g))
      .map(([, attributes]) => attributes.includes("open"));
  };
  assert.deepEqual(openGroups("/dashboard"), [false, false]);
  assert.deepEqual(openGroups("/dashboard/departments"), [true, false]);
  assert.deepEqual(
    openGroups(`/dashboard/reports/${dashboardPolicy.REPORTS[0].slug}`),
    [false, true]
  );

  const topLevelModuleLinks = Array.from(nav.matchAll(
    /<a\b([^>]*)href="(\/dashboard\/(?:customers|products|human-resources|departments|sales|reports))"([^>]*)>([^<]*)<\/a>/g
  ))
    .filter(([, beforeHref, , afterHref]) =>
      !`${beforeHref} ${afterHref}`.includes("um-side-sub-link")
    )
    .map(([, , href, , label]) => [href, label]);
  assert.deepEqual(topLevelModuleLinks, [
    ["/dashboard/customers", "Customers"],
    ["/dashboard/products", "Products"],
    ["/dashboard/sales", "Sales"],
  ]);

  const submoduleLinks = Array.from(nav.matchAll(
    /<a\b([^>]*)href="(\/dashboard\/(?:employees|jobs|departments))"([^>]*)>([^<]*)<\/a>/g
  )).map(([, beforeHref, href, afterHref, label]) => {
    assert.match(`${beforeHref} ${afterHref}`, /um-side-sub-link/);
    return [href, label];
  });
  assert.deepEqual(submoduleLinks, [
    ["/dashboard/employees", "Employees"],
    ["/dashboard/jobs", "Jobs"],
    ["/dashboard/departments", "Departments"],
  ]);
  const reportLinks = Array.from(nav.matchAll(
    /<a\b([^>]*)href="(\/dashboard\/reports\/[^"]+)"([^>]*)>([^<]*)<\/a>/g
  )).map(([, , href, , label]) => [href, label]);
  assert.deepEqual(
    reportLinks,
    dashboardPolicy.REPORTS.map((report) => [
      `/dashboard/reports/${report.slug}`,
      report.name,
    ])
  );
});

test("report detail routes remount their viewer and identify the selected report", async () => {
  const React = require("react");
  const calls = [];
  const imports = fixture().imports;
  imports["next/server"] = {
    ...imports["next/server"],
    connection: async () => { calls.push("connection"); },
  };
  imports["next/navigation"] = {
    notFound: () => { throw new Error("not-found"); },
    redirect: (path) => { throw new Error(`redirect:${path}`); },
  };
  imports["@/lib/dashboard-policy.mjs"] = {
    ...dashboardPolicy,
    canAccessReport: () => true,
  };
  imports["@/lib/require-right"] = {
    getDashboardAccess: async () => {
      calls.push("authorization");
      return { status: "ok", role: "Admin" };
    },
  };
  imports["@/components/dashboard-sidebar"] = { DashboardSidebar: () => null };
  imports["@/components/report-viewer"] = {
    ReportViewer: ({ report }) =>
      React.createElement("span", { "data-report": report }),
  };

  const page = loadRoute("app/dashboard/reports/[report]/page.tsx", imports).default;
  for (const report of dashboardPolicy.REPORTS) {
    const tree = await page({ params: Promise.resolve({ report: report.slug }) });
    assert.deepEqual(calls.splice(0), ["connection", "authorization"]);
    const viewer = tree.props.children[1].props.children[1].props.children;
    assert.equal(viewer.key, report.slug);
    assert.equal(viewer.props.report, report.slug);
    assert.ok(renderToStaticMarkup(tree).includes(`<h1>${report.name}</h1>`));
  }

  imports["@/lib/dashboard-policy.mjs"] = {
    ...dashboardPolicy,
    getAccessibleReports: () => dashboardPolicy.REPORTS,
  };
  imports["@/components/module-overview"] = { ModuleOverview: () => null };
  await loadRoute("app/dashboard/reports/page.tsx", imports).default();
  assert.deepEqual(calls, ["connection", "authorization"]);
});

test("report routes show the shared loading fallback while navigating", () => {
  const React = require("react");
  const routeLoading = loadRoute("components/route-loading.tsx", {});
  const { default: ReportsLoading } = loadRoute(
    "app/dashboard/reports/loading.tsx",
    { "@/components/route-loading": routeLoading }
  );
  const html = renderToStaticMarkup(React.createElement(ReportsLoading));

  assert.match(html, /aria-busy="true"/);
  assert.match(html, /aria-label="Loading reports"/);
  assert.match(html, /<h1>Loading\.\.\.<\/h1>/);
  assert.match(html, /route-loading-card route-loading-wide/);
});

test("sidebar nests only the HR submodules accessible to the User", () => {
  const React = require("react");
  const imports = {
    "next/link": {
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
  };
  const { DashboardSidebar } = loadRoute("components/dashboard-sidebar.tsx", imports);
  const catalogue = [
    { id: "hr", module: "HR", action: "ADD_JOB" },
    { id: "department", module: "DEPARTMENT", action: "ADD_DEPARTMENT" },
  ];
  const render = (moduleGrants) => renderToStaticMarkup(DashboardSidebar({
    access: {
      role: "User",
      catalogue,
      grants: [],
      moduleGrants,
    },
    active: "/dashboard",
  }));
  const hrOnly = render(["HR"]);
  const departmentOnly = render(["DEPARTMENT"]);

  assert.match(hrOnly, /Human Resources submodules/);
  assert.match(hrOnly, /href="\/dashboard\/employees"/);
  assert.match(hrOnly, /href="\/dashboard\/jobs"/);
  assert.doesNotMatch(hrOnly, /href="\/dashboard\/departments"/);
  assert.doesNotMatch(departmentOnly, /href="\/dashboard\/human-resources"/);
  assert.match(departmentOnly, /href="\/dashboard\/departments"/);
  assert.match(departmentOnly, /Human Resources submodules/);
  assert.doesNotMatch(departmentOnly, /href="\/dashboard\/employees"/);
  assert.doesNotMatch(departmentOnly, /href="\/dashboard\/jobs"/);
});

test("direct account changes cannot target Admin or Superadmin or escalate an Admin", async () => {
  for (const target of ["Admin", "Superadmin"]) {
    for (const changes of [{ isBlocked: true }, { isBlocked: false }, { firstName: "X", lastName: "Y" }]) {
      const { imports, data } = fixture({ role: "Admin" });
      data.app_user.push({
        id: "2", role_id: 2, status: "Active", is_blocked: false,
        approval_status: "Approved", auth_user_id: "target-auth",
      });

      data.role.push({ id: 2, name: target, status: "Active" });
      data.role.push({ id: 3, name: "User", status: "Active" });
      imports["@/lib/user-management.mjs"] = userManagement;
      const { PATCH } = loadRoute("app/api/admin/users/[id]/route.ts", imports);
      const response = await PATCH(request("/api/admin/users/2", "PATCH", changes), {
        params: Promise.resolve({ id: "2" }),
      });
      assert.equal(response.status, 404);
    }
  }
  const { imports } = fixture({ role: "Admin" });
  imports["@/lib/user-management.mjs"] = userManagement;
  const { PATCH } = loadRoute("app/api/admin/users/[id]/route.ts", imports);
  for (const [role, status] of [["Admin", 403], ["Superadmin", 403]]) {
    const response = await PATCH(request("/api/admin/users/2", "PATCH", { role }), {
      params: Promise.resolve({ id: "2" }),
    });
    assert.equal(response.status, status);
  }
});

test("direct Admin list API filters protected accounts before count and pagination", async () => {
  const { imports, data } = fixture({ role: "Admin" });
  Object.assign(data.app_user[0], {
    first_name: "Admin", last_name: "Account", email: "admin@example.invalid",
  });
  data.role.push({ id: 2, name: "User", status: "Active" });
  data.role.push({ id: 3, name: "Superadmin", status: "Active" });
  for (const [id, role_id, approval_status] of [
    ["2", 2, "Approved"], ["3", 2, "Pending"], ["4", 3, "Approved"],
  ]) {
    data.app_user.push({
      id, role_id, approval_status, first_name: id, last_name: "Account",
      email: `${id}@example.invalid`, status: "Active", is_blocked: false,
    });
  }
  imports["@/lib/user-management.mjs"] = userManagement;
  const { GET } = loadRoute("app/api/admin/users/route.ts", imports);
  const response = await GET(request("/api/admin/users?page=1&pageSize=1"));
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.equal(body.total, 2);
  assert.equal(body.users.length, 1);
  assert.equal(body.users[0].role, "Admin");
  for (const query of ["role=Superadmin", "status=Pending"]) {
    assert.equal((await GET(request(`/api/admin/users?${query}`))).status, 403);
  }
});
