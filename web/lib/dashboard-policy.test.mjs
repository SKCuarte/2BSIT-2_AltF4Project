
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadDashboardAccess } from "./dashboard-access.mjs";
import {
  canAccessModuleData,
  getEffectiveModuleRights,
  hasRight,
  MODULES,
  routeRequirement,
} from "./dashboard-policy.mjs";

function mockAdmin({
  role = "User", account = {}, permissions = [{ right_id: 1 }], failure,
  counts = {},
  modules = MODULES.map((entry, index) => ({ id: index + 1, code: entry.code })),
  rights = MODULES.map((entry, index) => ({
    id: index + 1,
    module_id: index + 1,
    action: "ADD",
    label: `Add ${entry.name}`,
    sort_order: 1,
  })).concat({
    id: 6, module_id: 1, action: "EDIT", label: "Edit Customer", sort_order: 2,
  }),
} = {}) {
  const calls = [];
  const responses = {
    app_user: { data: { id: 7, role_id: 3, status: "Active", is_blocked: false, approval_status: "Approved", ...account }, error: null },
    role: { data: { name: role }, error: null },
    module: { data: modules, error: null },
    rights: { data: rights, error: null },
    user_permission: { data: permissions, error: null },
  };

  return {
    calls,
    from(table) {
      const filters = [];
      let columns;
      const call = { table, filters, columns: undefined };
      calls.push(call);

      const query = {
        select(value) {
          columns = value;
          call.columns = value;
          return query;
        },
        limit() {
          return Promise.resolve({ error: null });
        },
        eq(column, value) {
          filters.push([column, value]);
          return query;
        },
        order() {
          return query;
        },
        maybeSingle() {
          if (failure === "status" && columns.includes("status")) {
            return Promise.resolve({ error: { code: "42703" } });
          }
          return Promise.resolve(
            failure === table
              ? { error: { code: "failure" } }
              : responses[table]
          );
        },
        then(resolve, reject) {
          const response = responses[table];
          return Promise.resolve(
            failure === table
              ? { error: { code: "failure" } }
              : {
                  ...response,
                  count: Object.hasOwn(counts, table)
                    ? counts[table]
                    : response.data.length,
                }
          ).then(resolve, reject);
        },
      };

      return query;
    },
  };
}

test("regular users receive only their active assigned module and action rights", async () => {
  const admin = mockAdmin();
  const access = await loadDashboardAccess(admin, "auth-id");

  assert.equal(access.status, "ok");
  assert.equal(hasRight(access, "CUSTOMER"), true);
  assert.equal(hasRight(access, "CUSTOMER", "ADD"), true);
  assert.equal(hasRight(access, "CUSTOMER", "EDIT"), false);
  assert.equal(hasRight(access, "PRODUCT"), false);

  assert.ok(
    admin.calls.find((call) => call.table === "user_permission")
      .filters.some(([key, value]) => key === "status" && value === "Active")
  );

  assert.equal(
    admin.calls.filter((call) => call.table === "app_user").length,
    1
  );
});

test("dashboard access returns the current stored profile name for every role", async () => {
  for (const role of ["User", "Admin", "Superadmin"]) {
    const storedName = {
      first_name: `${role} First`,
      last_name: "Account",
    };
    const admin = mockAdmin({ role, account: storedName });
    const access = await loadDashboardAccess(admin, "auth-id");
    assert.ok(admin.calls[0].columns.includes("first_name, last_name"));
    assert.equal(access.status, "ok");
    assert.equal(access.firstName, storedName.first_name);
    assert.equal(access.lastName, storedName.last_name);

    const updatedAccess = await loadDashboardAccess(
      mockAdmin({
        role,
        account: { first_name: "Updated", last_name: "Name" },
      }),
      "auth-id"
    );
    assert.equal(updatedAccess.status, "ok");
    assert.equal(updatedAccess.firstName, "Updated");
    assert.equal(updatedAccess.lastName, "Name");
  }
});

test("revoked rights are absent on the next dashboard access load", async () => {
  const permissions = [{ right_id: 1 }];
  const admin = mockAdmin({ permissions });
  const firstAccess = await loadDashboardAccess(admin, "auth-id");
  assert.equal(hasRight(firstAccess, "CUSTOMER", "ADD"), true);

  permissions.length = 0;
  const nextAccess = await loadDashboardAccess(admin, "auth-id");
  assert.equal(hasRight(nextAccess, "CUSTOMER", "ADD"), false);
  assert.equal(
    admin.calls.filter((call) => call.table === "user_permission").length,
    2
  );
});

test("incomplete or unavailable catalogue and assignment counts fail closed", async () => {
  for (const role of ["User", "Admin", "Superadmin"]) {
    for (const counts of [{ rights: 7 }, { module: null }]) {
      assert.equal(
        (await loadDashboardAccess(mockAdmin({ role, counts }), "auth-id")).status,
        "unavailable"
      );
    }
  }

  assert.equal(
    (await loadDashboardAccess(
      mockAdmin({ counts: { user_permission: 2 } }),
      "auth-id"
    )).status,
    "unavailable"
  );
});

test("Admin and Superadmin receive the 36 existing active checklist rights implicitly", async () => {
  const migration = readFileSync(new URL("../../db/migrations/003_user_management.sql", import.meta.url), "utf8");
  const entries = [...migration.matchAll(/\('([A-Z_]+)', '([A-Z]+)', '([A-Z_]+)', '([^']+)', (\d+)\)/g)];
  assert.equal(entries.length, 36);
  const modules = MODULES.map((entry, index) => ({ id: index + 1, code: entry.code }));
  const rights = entries.map(([, , code, action, label, sortOrder], index) => ({
    id: index + 1,
    module_id: modules.find((module) => module.code === code).id,
    action,
    label,
    sort_order: Number(sortOrder),
  }));
  for (const role of ["Admin", "Superadmin"]) {
    const admin = mockAdmin({ role, modules, rights, permissions: [] });
    const access = await loadDashboardAccess(admin, "auth-id");
    assert.equal(access.status, "ok");
    for (const [, , module, action] of entries) assert.equal(hasRight(access, module, action), true);
    assert.equal(hasRight(access, "PRODUCT", "BOGUS"), false);
    assert.equal(admin.calls.some((call) => call.table === "user_permission"), false);
  }
});

test("an explicitly invalid action never becomes a module-level check", async () => {
  const access = await loadDashboardAccess(mockAdmin(), "auth-id");

  assert.equal(hasRight(access, "CUSTOMER"), true);

  for (const action of ["", null, false, 0]) {
    assert.equal(hasRight(access, "CUSTOMER", action), false);
  }
});

test("all roles reject inactive modules and modules without active rights", async () => {
  const modules = [
    { id: 1, code: "CUSTOMER" },
    { id: 2, code: "PRODUCT" },
  ];

  const rights = [
    { id: 1, module_id: 1, action: "ADD", label: "Add Customer", sort_order: 1 },
    { id: 3, module_id: 3, action: "ADD", label: "Add inactive module right", sort_order: 1 },
  ];

  for (const role of ["User", "Admin", "Superadmin"]) {
    const access = await loadDashboardAccess(
      mockAdmin({ role, modules, rights }),
      "auth-id"
    );

    assert.equal(access.status, "ok");
    assert.equal(hasRight(access, "CUSTOMER"), true);
    assert.equal(hasRight(access, "PRODUCT"), false);
    assert.equal(hasRight(access, "HR"), false);
    assert.equal(hasRight(access, "HR", "ADD"), false);
  }
});

test("module permissions display active user assignments and implicit role rights dynamically", async () => {
  const userAccess = await loadDashboardAccess(mockAdmin({
    permissions: [{ right_id: 1 }, { right_id: 6 }],
  }), "auth-id");
  assert.deepEqual(
    getEffectiveModuleRights(userAccess, "CUSTOMER").map((right) => right.label),
    ["Add Customers", "Edit Customer"]
  );
  assert.deepEqual(getEffectiveModuleRights(userAccess, "PRODUCT"), []);

  const adminAccess = await loadDashboardAccess(mockAdmin({ role: "Admin", permissions: [] }), "auth-id");
  assert.deepEqual(
    getEffectiveModuleRights(adminAccess, "CUSTOMER").map((right) => right.label),
    ["Add Customers", "Edit Customer"]
  );
  assert.deepEqual(getEffectiveModuleRights(adminAccess, "unknown"), []);
});

test("every placeholder module has a description derived from its existing purpose", () => {
  assert.equal(
    MODULES.find((module) => module.code === "SALES").description,
    "Sales transactions and sales detail operations."
  );
  assert.ok(MODULES.every((module) => typeof module.description === "string" && module.description.length > 0));
});

test("Admin module data access is implicit for Customer and Product", async () => {
  const access = await loadDashboardAccess(mockAdmin({ role: "Admin" }), "auth-id");
  const customerAndProductAccess = {
    ...access,
    catalogue: [
      ...access.catalogue,
      { id: "customer-delete", module: "CUSTOMER", action: "DELETE", label: "Delete Customer" },
      { id: "product-edit", module: "PRODUCT", action: "EDIT", label: "Edit Product" },
      { id: "product-delete", module: "PRODUCT", action: "DELETE", label: "Delete Product" },
    ],
  };

  for (const entry of MODULES) {
    const allowed = entry.code === "CUSTOMER" || entry.code === "PRODUCT";
    assert.equal(canAccessModuleData(customerAndProductAccess, entry.code), allowed, entry.code);
    for (const action of ["ADD", "EDIT", "DELETE"]) {
      assert.equal(canAccessModuleData(customerAndProductAccess, entry.code, action), allowed, `${entry.code}.${action}`);
    }
  }
});

test("regular Customer data access follows each assigned Customer right", () => {
  const access = {
    role: "User",
    catalogue: [
      { id: "add", module: "CUSTOMER", action: "ADD" },
      { id: "edit", module: "CUSTOMER", action: "EDIT" },
      { id: "delete", module: "CUSTOMER", action: "DELETE" },
    ],
    grants: [{ id: "edit", module: "CUSTOMER", action: "EDIT" }],
  };

  assert.equal(canAccessModuleData(access, "CUSTOMER"), true);
  assert.equal(canAccessModuleData(access, "CUSTOMER", "EDIT"), true);
  assert.equal(canAccessModuleData(access, "CUSTOMER", "ADD"), false);
  assert.equal(canAccessModuleData(access, "CUSTOMER", "DELETE"), false);
});

test("regular Product data access follows assigned Product rights", () => {
  const access = {
    role: "User",
    catalogue: [
      { id: "product-edit", module: "PRODUCT", action: "EDIT" },
      { id: "product-delete", module: "PRODUCT", action: "DELETE" },
    ],
    grants: [{ id: "product-edit", module: "PRODUCT", action: "EDIT" }],
  };

  assert.equal(canAccessModuleData(access, "PRODUCT"), true);
  assert.equal(canAccessModuleData(access, "PRODUCT", "EDIT"), true);
  assert.equal(canAccessModuleData(access, "PRODUCT", "DELETE"), false);
});

test("inactive, blocked, pending, and rejected accounts and failed lookups fail closed", async () => {
  for (const role of ["User", "Admin", "Superadmin"]) {
    for (const account of [
      { status: "Inactive" },
      { is_blocked: true },
      { approval_status: "Pending" },
      { approval_status: "Rejected" },
    ]) {
      assert.equal(
        (await loadDashboardAccess(mockAdmin({ role, account }), "auth-id")).status,
        "forbidden"
      );
    }
  }

  assert.equal(
    (await loadDashboardAccess(
      mockAdmin({ failure: "user_permission" }),
      "auth-id"
    )).status,
    "unavailable"
  );

  assert.equal(
    (await loadDashboardAccess(
      mockAdmin({ failure: "status" }),
      "auth-id"
    )).status,
    "unavailable"
  );
});

test("Customer collection actions are mapped while nested and other writes remain guarded", () => {
  assert.deepEqual(
    routeRequirement("/dashboard/customers", "GET"),
    { module: "CUSTOMER", unsupported: false }
  );

  assert.deepEqual(
    routeRequirement("/api/customers", "POST"),
    { module: "CUSTOMER", action: "ADD", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/customers", "PATCH"),
    { module: "CUSTOMER", action: "EDIT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/customers", "DELETE"),
    { module: "CUSTOMER", action: "DELETE", unsupported: false }
  );

  assert.deepEqual(
    routeRequirement("/api/customers/123", "GET"),
    { module: "CUSTOMER", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/api/customers/C-010", "DELETE"),
    { module: "CUSTOMER", action: "DELETE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/customers/C-010", "PATCH"),
    {
      module: "CUSTOMER",
      action: "DELETE",
      adminOnly: true,
      unsupported: false,
    }
  );
  assert.deepEqual(
    routeRequirement("/api/customers/C-010", "PUT"),
    { module: "CUSTOMER", unsupported: true }
  );

  assert.deepEqual(
    routeRequirement("/api/products", "POST"),
    { module: "PRODUCT", action: "ADD", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/products", "PUT"),
    { module: "PRODUCT", action: "EDIT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100", "DELETE"),
    { module: "PRODUCT", action: "DELETE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100", "PATCH"),
    {
      module: "PRODUCT",
      action: "DELETE",
      adminOnly: true,
      unsupported: false,
    }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100", "PUT"),
    { module: "PRODUCT", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100/price-history", "GET"),
    { module: "PRODUCT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100/price-history", "POST"),
    { module: "PRODUCT", action: "ADD_PRICE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100/price-history/2026-10-01", "PUT"),
    { module: "PRODUCT", action: "EDIT_PRICE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100/price-history/2026-10-01", "DELETE"),
    { module: "PRODUCT", action: "DELETE_PRICE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100/price-history/2026-10-01", "PATCH"),
    {
      module: "PRODUCT",
      action: "DELETE_PRICE",
      adminOnly: true,
      unsupported: false,
    }
  );
  assert.deepEqual(
    routeRequirement("/api/products/P-100/price-history/2026-10-01", "POST"),
    { module: "PRODUCT", unsupported: true }
  );

  assert.equal(routeRequirement("/api/admin/users", "GET"), null);
});

test("Sprint 1 business modules are placeholders with no business-table binding", () => {
  assert.deepEqual(MODULES.map((entry) => entry.code), ["CUSTOMER", "PRODUCT", "HR", "SALES", "REPORTS"]);
  for (const entry of MODULES) {
    assert.equal(Object.hasOwn(entry, "table"), false, entry.code);
    assert.equal(Object.hasOwn(entry, "stat"), false, entry.code);
  }
});
