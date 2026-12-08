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
    grantActions = ["ADD"], includeProduct = false,
  } = options;
  const calls = [];
  const account = { id: 7, role_id: 1, status, is_blocked: blocked, approval_status: approval };
  const data = {
    app_user: [account],
    role: [{ id: 1, name: role, status: "Active" }],
    module: [
      { id: 1, code: "CUSTOMER", status: moduleActive ? "Active" : "Inactive" },
      ...(includeProduct ? [{ id: 2, code: "PRODUCT", status: "Active" }] : []),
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
        }[action],
        status: grantStatus,
      }))
      : [],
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
            operator === "in" ? value.includes(row[key]) : row[key] === value)));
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

test("module API proxy checks authenticated roles, grants, account state, and mappings", async (t) => {
  const cases = [
    ["unauthenticated", { signedIn: false }, "/api/customers", "GET", 401],
    ["User without grant", { hasGrant: false }, "/api/customers", "GET", 403],
    ["User with active grant", {}, "/api/customers", "GET", 200],
    ["User with inactive grant", { grantStatus: "Inactive" }, "/api/customers", "GET", 403],
    ["Admin without grant has implicit Customer access", { role: "Admin", hasGrant: false }, "/api/customers", "GET", 200],
    ["Admin with grant has Customer access", { role: "Admin", hasGrant: true }, "/api/customers", "GET", 200],
    ["Admin sees unavailable module", { role: "Admin", hasGrant: false }, "/dashboard/customers", "GET", 200],
    ["Superadmin", { role: "Superadmin", hasGrant: false }, "/api/customers", "GET", 200],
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

test("missing status schema fails closed for login and proxy", async () => {
  const login = fixture({ statusColumnMissing: true });
  const { POST: signIn } = loadRoute("app/api/auth/login/route.ts", login.imports);
  const response = await signIn(request("/api/auth/login", "POST", {
    email: "test@example.invalid", password: "password",
  }));
  assert.equal(response.status, 503);
  assert.deepEqual(login.calls, ["signOut"]);

  const { imports } = fixture({ statusColumnMissing: true });
  const { proxy } = loadRoute("proxy.ts", imports);
  assert.equal((await proxy(request("/api/customers"))).status, 503);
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

test("rights grid selects and saves the existing catalogue entries", async () => {
  const modules = [{ id: "1", code: "CUSTOMER", name: "Customers", rights: [
    { id: "1", code: "CUSTOMER_ADD", label: "Add customer", assigned: false },
    { id: "2", code: "CUSTOMER_EDIT", label: "Edit customer", assigned: false },
  ] }];
  const state = [
    { userId: "7", status: "ready", modules },
    { userId: "7", ids: new Set() }, false, "", false,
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
  assert.match(html, /0 of 2 selected/);
  assert.match(html, /class="um-rights-grid"/);
  assert.match(html, /Newly approved accounts start with no rights/);
  assert.match(html, />Select all</);
  assert.match(html, />Clear all</);
  assert.match(html, /aria-label="Select all Customers rights"/);
  assert.match(html, /aria-label="Clear all Customers rights"/);
  findElement(tree, (element) => element.type === "button" && element.props.children === "Select all").props.onClick();
  tree = render();
  assert.match(renderToStaticMarkup(tree), /2 of 2 selected/);
  findElement(tree, (element) => element.type === "button" && element.props["aria-label"] === "Clear all Customers rights").props.onClick();
  tree = render();
  assert.match(renderToStaticMarkup(tree), /0 of 2 selected/);
  findElement(tree, (element) => element.type === "button" && element.props["aria-label"] === "Select all Customers rights").props.onClick();
  tree = render();
  await findElement(tree, (element) => element.type === "button" && element.props.children === "Save rights").props.onClick();
  tree = render();
  assert.match(renderToStaticMarkup(tree), /class="msg ok" role="status"/);
  assert.deepEqual(requests, [{ rightIds: ["1", "2"] }]);

  saveResponse = Response.json({ error: "Permission update rejected." }, { status: 403 });
  findElement(tree, (element) => element.type === "button" && element.props.children === "Clear all").props.onClick();
  tree = render();
  await findElement(tree, (element) => element.type === "button" && element.props.children === "Save rights").props.onClick();
  tree = render();
  const errorMessage = findElement(tree, (element) => element.type === "p" && element.props.children === "Permission update rejected.");
  assert.ok(errorMessage);
  assert.equal(errorMessage.props.className, "msg");
  assert.deepEqual(requests, [{ rightIds: ["1", "2"] }, { rightIds: [] }]);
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
        role !== "User" || entry.code === "CUSTOMER",
        `${role} ${entry.code} shortcut`
      );
    }
    assert.equal(html.includes('href="/dashboard/users"'), canManageUsers);
    assert.doesNotMatch(html, /Manage users/);
    assert.doesNotMatch(html, /Pending Approvals|Edit User|<table|No access/);
    assert.deepEqual(businessTables, [], role);
  }
});

test("user management and approval routes authorize before invoking business logic", async (t) => {
  const routes = [
    ["users GET", "app/api/admin/users/route.ts", "GET", "/api/admin/users", undefined, "list", 200],
    ["users POST", "app/api/admin/users/route.ts", "POST", "/api/admin/users", { firstName: "Test", lastName: "User", email: "test@example.invalid" }, "provision", 201],
    ["user PATCH", "app/api/admin/users/[id]/route.ts", "PATCH", "/api/admin/users/2", { isBlocked: true }, "update", 200],
    ["rights GET", "app/api/admin/users/[id]/rights/route.ts", "GET", "/api/admin/users/2/rights", undefined, "rights", 200],
    ["rights POST", "app/api/admin/users/[id]/rights/route.ts", "POST", "/api/admin/users/2/rights", { rightIds: ["1"] }, "saveRights", 200],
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
  const imports = {
    "next/server": { connection: async () => {} },
    "next/navigation": { redirect: (path) => { throw new Error(`redirect:${path}`); } },
    "next/link": { default: () => null },
    "@/components/dashboard-sidebar": { DashboardSidebar: sidebar },
    "@/components/user-management": { UserManagement: management },
    "@/components/superadmin-approval-panel": { SuperadminApprovalPanel: approvalPanel },
    "@/lib/dashboard-policy.mjs": { MODULES: [], hasRight: () => false },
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
    } else {
      await assert.rejects(userPage(), /redirect:\/no-access/);
    }
    assert.equal(contains(await dashboard(), management), false);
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
          assert.equal(name, "manage_user_permissions_managed_roles");
          writes++;
          return { data: 1, error: null };
        };
        imports["@/lib/rights-management.mjs"] = rightsRead;
        imports["@/lib/rights-management-write.mjs"] = rightsWrite;
        const route = loadRoute("app/api/admin/users/[id]/rights/route.ts", imports);
        const response = await route[method](
          request("/api/admin/users/2/rights", method, method === "POST" ? { rightIds: ["1"] } : undefined),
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

test("sidebar exposes User Management only to Admin and Superadmin", () => {
  const React = require("react");
  const imports = {
    "next/link": { default: ({ href, children }) => React.createElement("a", { href }, children) },
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": { MODULES: [], hasRight: () => false },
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
    assert.match(html, new RegExp(`<strong>${role} Account</strong>`));
    assert.match(html, new RegExp(`<small>${role}</small>`));
  }
});

test("sidebar falls back only when both saved name fields are unavailable", () => {
  const React = require("react");
  const imports = {
    "next/link": { default: ({ href, children }) => React.createElement("a", { href }, children) },
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": { MODULES: [], hasRight: () => false },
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
    "next/link": { default: ({ href, children }) => React.createElement("a", { href }, children) },
    "@/components/logout-button": { LogoutButton: () => null },
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
  };
  const { DashboardSidebar } = loadRoute("components/dashboard-sidebar.tsx", imports);
  const html = renderToStaticMarkup(DashboardSidebar({
    access: { role: "Admin", catalogue: [], grants: [] }, active: "/dashboard",
  }));
  for (const entry of dashboardPolicy.MODULES) assert.match(html, new RegExp(`href="/dashboard/${entry.slug}"`));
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

