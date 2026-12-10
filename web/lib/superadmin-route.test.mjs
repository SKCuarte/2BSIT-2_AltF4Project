import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { getAdminProvisioningAccess } from "./admin-provisioning.mjs";

const require = createRequire(import.meta.url);

function loadSuperadminRoute({ account, authUser = { id: "auth-1", app_metadata: {} } }) {
  const admin = {
    from() {
      let columns = "";
      const query = {
        select(value) {
          columns = value;
          return query;
        },
        limit() {
          return Promise.resolve({
            error: columns === "role_id" ? { code: "42703" } : null,
          });
        },
        eq() {
          return query;
        },
        maybeSingle() {
          return Promise.resolve({ data: account, error: null });
        },
      };
      return query;
    },
  };
  const sourcePath = fileURLToPath(
    new URL("./superadmin-route.ts", import.meta.url)
  );
  const javascript = ts.transpileModule(readFileSync(sourcePath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: sourcePath,
  }).outputText;
  const loaded = { exports: {} };

  new Function("require", "module", "exports", javascript)(
    (name) => {
      if (name === "server-only") return {};
      if (name === "@supabase/ssr") {
        return {
          createServerClient: () => ({
            auth: { getUser: async () => ({ data: { user: authUser }, error: null }) },
          }),
        };
      }
      if (name === "next/headers") {
        return { cookies: async () => ({ getAll: () => [], set: () => {} }) };
      }
      if (name === "@/lib/admin-provisioning.mjs") {
        return { getAdminProvisioningAccess };
      }
      if (name === "@/lib/supabase-admin") {
        return {
          createSupabaseAdminClient: () => admin,
          getSupabaseServerConfig: () => ({ url: "https://example.invalid", anonKey: "test" }),
        };
      }
      return require(name);
    },
    loaded,
    loaded.exports
  );

  return loaded.exports.requireSuperadmin;
}

function eligibleAccount(role, overrides = {}) {
  return {
    id: 17,
    role,
    is_blocked: false,
    approval_status: "Approved",
    status: "Active",
    ...overrides,
  };
}

test("requires an authenticated eligible Superadmin, not another role", async () => {
  const allowed = await loadSuperadminRoute({
    account: eligibleAccount("Superadmin"),
  })();
  assert.equal(allowed.ok, true);
  assert.equal(allowed.role, "Superadmin");

  for (const role of ["Admin", "User"]) {
    const denied = await loadSuperadminRoute({
      account: eligibleAccount(role),
    })();
    assert.equal(denied.ok, false, `${role} must be denied`);
    assert.equal(denied.status, 403);
  }
});

test("denies Superadmins whose account is pending, inactive, blocked or in setup", async () => {
  for (const account of [
    eligibleAccount("Superadmin", { approval_status: "Pending" }),
    eligibleAccount("Superadmin", { status: "Inactive" }),
    eligibleAccount("Superadmin", { is_blocked: true }),
  ]) {
    const denied = await loadSuperadminRoute({ account })();
    assert.equal(denied.ok, false);
    assert.equal(denied.status, 403);
  }

  const setupRequired = await loadSuperadminRoute({
    account: eligibleAccount("Superadmin"),
    authUser: {
      id: "auth-1",
      app_metadata: { must_change_password: true },
    },
  })();
  assert.equal(setupRequired.ok, false);
  assert.equal(setupRequired.status, 403);
});

test("requires a signed-in identity", async () => {
  const requireSuperadmin = loadSuperadminRoute({
    account: eligibleAccount("Superadmin"),
    authUser: null,
  });
  const authorization = await requireSuperadmin();

  assert.equal(authorization.ok, false);
  assert.equal(authorization.status, 401);
});
