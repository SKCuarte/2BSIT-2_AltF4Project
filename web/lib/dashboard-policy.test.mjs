
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { loadDashboardAccess } from "./dashboard-access.mjs";
import {
  canAccessReport,
  canAccessModuleData,
  getAccessibleReports,
  getAccessibleHRSubmodules,
  getEffectiveModuleRights,
  canAccessEmployeeData,
  canAccessJobData,
  hasEmployeeRight,
  hasJobHistoryRight,
  hasJobModuleAccess,
  hasJobRight,
  canAccessJobHistoryData,
  getDashboardSidebarAccess,
  HR_SUBMODULES,
  REPORTS,
  hasModuleAccess,
  hasRight,
  MODULES,
  routeRequirement,
} from "./dashboard-policy.mjs";

function mockAdmin({
  role = "User", account = {}, permissions = [{ right_id: 1 }], failure,
  modulePermissionError,
  modulePermissions = [],
  counts = {},
  modules = MODULES.map((entry, index) => ({ id: index + 1, code: entry.code })),
  rights = MODULES.map((entry, index) => ({
    id: index + 1,
    module_id: index + 1,
    action: "ADD",
    label: `Add ${entry.name}`,
    sort_order: 1,
  })).concat({
    id: 100, module_id: 1, action: "EDIT", label: "Edit Customer", sort_order: 2,
  }),
} = {}) {
  const calls = [];
  const responses = {
    app_user: { data: { id: 7, role_id: 3, status: "Active", is_blocked: false, approval_status: "Approved", ...account }, error: null },
    role: { data: { name: role }, error: null },
    module: { data: modules, error: null },
    rights: { data: rights, error: null },
    user_permission: { data: permissions, error: null },
    user_module_access: { data: modulePermissions, error: null },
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
          if (failure === "status" && columns === "status") {
            return Promise.resolve({ error: { code: "42703" } });
          }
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
            table === "user_module_access" && modulePermissionError
              ? { data: null, error: modulePermissionError, count: null }
              : failure === table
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
  assert.equal(access.moduleGrants.length, 0);

  assert.ok(
    admin.calls.find((call) => call.table === "user_permission")
      .filters.some(([key, value]) => key === "status" && value === "Active")
  );

  assert.ok(
    admin.calls.some((call) =>
      call.table === "app_user" &&
      typeof call.columns === "string" &&
      call.columns.includes("first_name") &&
      call.columns.includes("role_id")
    )
  );
});

test("module-only grants permit viewing but no action rights", async () => {
  const admin = mockAdmin({
    permissions: [],
    modulePermissions: [{ module_id: 1 }],
  });
  const access = await loadDashboardAccess(admin, "auth-id");

  assert.equal(access.status, "ok");
  assert.equal(hasModuleAccess(access, "CUSTOMER"), true);
  assert.equal(canAccessModuleData(access, "CUSTOMER"), true);
  assert.equal(getEffectiveModuleRights(access, "CUSTOMER").length, 0);
  for (const action of ["ADD", "EDIT", "DELETE"]) {
    assert.equal(hasRight(access, "CUSTOMER", action), false);
    assert.equal(canAccessModuleData(access, "CUSTOMER", action), false);
  }
});

test("dashboard access returns the current stored profile name for every role", async () => {
  for (const role of ["User", "Admin", "Superadmin"]) {
    const storedName = {
      first_name: `${role} First`,
      last_name: "Account",
    };
    const admin = mockAdmin({ role, account: storedName });
    const access = await loadDashboardAccess(admin, "auth-id");
    assert.ok(
      admin.calls.some((call) =>
        call.table === "app_user" &&
        typeof call.columns === "string" &&
        call.columns.includes("first_name") &&
        call.columns.includes("last_name")
      )
    );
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
    for (const counts of [{ rights: 6 }, { module: null }]) {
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
  assert.equal(
    (await loadDashboardAccess(
      mockAdmin({ counts: { user_module_access: null } }),
      "auth-id"
    )).status,
    "unavailable"
  );
  assert.equal(
    (await loadDashboardAccess(
      mockAdmin({ failure: "user_module_access" }),
      "auth-id"
    )).status,
    "unavailable"
  );
});

test("a missing module-access relation disables module-only grants without granting access", async () => {
  const access = await loadDashboardAccess(
    mockAdmin({
      modulePermissionError: { code: "PGRST205" },
      modulePermissions: [{ module_id: 3 }],
    }),
    "auth-id"
  );

  assert.equal(access.status, "ok");
  assert.deepEqual(access.moduleGrants, []);
  assert.deepEqual(access.grants.map((right) => right.id), ["1"]);
  assert.equal(hasModuleAccess(access, "CUSTOMER"), true);
  assert.equal(hasModuleAccess(access, "HR"), false);
});

test("Admin and Superadmin receive the 36 existing active checklist rights implicitly", async () => {
  const migration = readFileSync(new URL("../../db/migrations/003_user_management.sql", import.meta.url), "utf8");
  const entries = [...migration.matchAll(/\('([A-Z_]+)', '([A-Z]+)', '([A-Z_]+)', '([^']+)', (\d+)\)/g)];
  assert.equal(entries.length, 36);
  const modules = MODULES.map((entry, index) => ({ id: index + 1, code: entry.code }));
  const rights = entries.map(([rightCode, , code, action, label, sortOrder], index) => ({
    id: index + 1,
    module_id: modules.find((module) =>
      module.code === (rightCode.startsWith("DEPARTMENT_") ? "DEPARTMENT" : code)
    ).id,
    action,
    label,
    sort_order: Number(sortOrder),
  }));
  for (const role of ["Admin", "Superadmin"]) {
    const admin = mockAdmin({ role, modules, rights, permissions: [] });
    const access = await loadDashboardAccess(admin, "auth-id");
    assert.equal(access.status, "ok");
    for (const [rightCode, , module, action] of entries) {
      assert.equal(
        hasRight(access, rightCode.startsWith("DEPARTMENT_") ? "DEPARTMENT" : module, action),
        true
      );
    }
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

test("Job authorization remains independent and grants Admin and Superadmin implicit access", () => {
  const catalogue = [
    { id: "13", module: "HR", action: "ADD_JOB", label: "Add Job" },
    { id: "14", module: "HR", action: "EDIT_JOB", label: "Edit Job" },
    { id: "15", module: "HR", action: "DELETE_JOB", label: "Delete Job" },
  ];

  for (const role of ["Admin", "Superadmin"]) {
    const access = {
      status: "ok",
      role,
      catalogue,
      grants: [],
      moduleGrants: [],
    };
    assert.equal(hasJobModuleAccess(access), true);
    assert.equal(hasJobRight(access, "ADD_JOB"), true);
    assert.equal(hasJobRight(access, "EDIT_JOB"), true);
    assert.equal(hasJobRight(access, "DELETE_JOB"), true);
    assert.equal(canAccessJobData(access), true);
  }

  const addOnly = {
    status: "ok",
    role: "User",
    catalogue,
    grants: [catalogue[0]],
    moduleGrants: [],
  };
  assert.equal(hasJobModuleAccess(addOnly), true);
  assert.equal(hasJobRight(addOnly, "ADD_JOB"), true);
  assert.equal(hasJobRight(addOnly, "EDIT_JOB"), false);
  assert.equal(hasJobRight(addOnly, "DELETE_JOB"), false);
  assert.equal(canAccessJobData(addOnly, "ADD_JOB"), true);
  assert.equal(canAccessJobData(addOnly, "EDIT_JOB"), false);

  const noGrants = {
    status: "ok",
    role: "User",
    catalogue,
    grants: [],
    moduleGrants: [],
  };
  assert.equal(hasJobModuleAccess(noGrants), false);
  assert.equal(canAccessJobData(noGrants), false);
});

test("Employee Add, Edit, and Delete rights are role-aware and independent", () => {
  const catalogue = [
    { id: "14", module: "HR", action: "ADD_EMPLOYEE", label: "Add Employee" },
    { id: "15", module: "HR", action: "EDIT_EMPLOYEE", label: "Edit Employee" },
    { id: "16", module: "HR", action: "DELETE_EMPLOYEE", label: "Delete Employee" },
  ];

  for (const role of ["Admin", "Superadmin"]) {
    const access = {
      status: "ok",
      role,
      catalogue,
      grants: [],
      moduleGrants: [],
    };
    assert.equal(canAccessEmployeeData(access, "ADD_EMPLOYEE"), true);
    assert.equal(canAccessEmployeeData(access, "EDIT_EMPLOYEE"), true);
    assert.equal(canAccessEmployeeData(access, "DELETE_EMPLOYEE"), true);
  }

  const addOnly = {
    status: "ok",
    role: "User",
    catalogue,
    grants: [catalogue[0]],
    moduleGrants: [],
  };
  assert.equal(hasEmployeeRight(addOnly, "ADD_EMPLOYEE"), true);
  assert.equal(canAccessEmployeeData(addOnly, "ADD_EMPLOYEE"), true);
  assert.equal(hasEmployeeRight(addOnly, "EDIT_EMPLOYEE"), false);
  assert.equal(canAccessEmployeeData(addOnly, "EDIT_EMPLOYEE"), false);
  assert.equal(canAccessEmployeeData(addOnly, "DELETE_EMPLOYEE"), false);
  const deleteOnly = {
    ...addOnly,
    grants: [catalogue[2]],
  };
  assert.equal(canAccessEmployeeData(deleteOnly, "DELETE_EMPLOYEE"), true);
  assert.equal(canAccessEmployeeData(deleteOnly, "ADD_EMPLOYEE"), false);
  assert.equal(canAccessEmployeeData(deleteOnly, "EDIT_EMPLOYEE"), false);
});

test("module permissions display active user assignments and implicit role rights dynamically", async () => {
  const userAccess = await loadDashboardAccess(mockAdmin({
    permissions: [{ right_id: 1 }, { right_id: 100 }],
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

test("Admin module data access is implicit for Customer, Product, and Sales", async () => {
  const access = await loadDashboardAccess(mockAdmin({ role: "Admin" }), "auth-id");
  const customerAndProductAccess = {
    ...access,
    catalogue: [
      ...access.catalogue,
      { id: "customer-delete", module: "CUSTOMER", action: "DELETE", label: "Delete Customer" },
      { id: "product-edit", module: "PRODUCT", action: "EDIT", label: "Edit Product" },
      { id: "product-delete", module: "PRODUCT", action: "DELETE", label: "Delete Product" },
      { id: "department-add", module: "DEPARTMENT", action: "ADD_DEPARTMENT", label: "Add Department" },
      { id: "department-edit", module: "DEPARTMENT", action: "EDIT_DEPARTMENT", label: "Edit Department" },
      { id: "department-delete", module: "DEPARTMENT", action: "DELETE_DEPARTMENT", label: "Delete Department" },
      { id: "sales-add", module: "SALES", action: "ADD_SALE", label: "Add Sale" },
      { id: "sales-edit", module: "SALES", action: "EDIT_SALE", label: "Edit Sale" },
      { id: "sales-delete", module: "SALES", action: "DELETE_SALE", label: "Delete Sale" },
    ],
  };

  for (const entry of MODULES) {
    const allowed = ["CUSTOMER", "PRODUCT", "DEPARTMENT", "SALES"].includes(entry.code);
    assert.equal(canAccessModuleData(customerAndProductAccess, entry.code), allowed, entry.code);
    const actions = entry.code === "DEPARTMENT"
      ? ["ADD_DEPARTMENT", "EDIT_DEPARTMENT", "DELETE_DEPARTMENT"]
      : entry.code === "SALES"
        ? ["ADD_SALE", "EDIT_SALE", "DELETE_SALE"]
        : ["ADD", "EDIT", "DELETE"];
    for (const action of actions) {
      assert.equal(canAccessModuleData(customerAndProductAccess, entry.code, action), allowed, `${entry.code}.${action}`);
    }
  }
});

test("Sales Detail data access follows existing Admin, Superadmin, and User rights", () => {
  const catalogue = [
    "VIEW_SALE_DETAIL",
    "ADD_SALE_DETAIL",
    "EDIT_SALE_DETAIL",
    "DELETE_SALE_DETAIL",
  ].map((action) => ({ id: action, module: "SALES", action }));
  const adminAccess = {
    role: "Admin",
    catalogue,
    grants: catalogue,
  };
  const superadminAccess = {
    role: "Superadmin",
    catalogue,
    grants: [],
  };
  const userAccess = {
    role: "User",
    catalogue,
    grants: [catalogue[0]],
  };

  for (const action of catalogue.map((right) => right.action)) {
    assert.equal(canAccessModuleData(adminAccess, "SALES", action), true);
    assert.equal(canAccessModuleData(superadminAccess, "SALES", action), true);
    assert.equal(
      canAccessModuleData(userAccess, "SALES", action),
      action === "VIEW_SALE_DETAIL"
    );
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

test("Department module visibility and action rights are independent", () => {
  const catalogue = [
    { id: "department-add", module: "DEPARTMENT", action: "ADD_DEPARTMENT" },
    { id: "department-edit", module: "DEPARTMENT", action: "EDIT_DEPARTMENT" },
    { id: "department-delete", module: "DEPARTMENT", action: "DELETE_DEPARTMENT" },
  ];
  const moduleOnlyAccess = {
    role: "User",
    catalogue,
    grants: [],
    moduleGrants: ["DEPARTMENT"],
  };

  assert.equal(hasModuleAccess(moduleOnlyAccess, "DEPARTMENT"), true);
  assert.equal(canAccessModuleData(moduleOnlyAccess, "DEPARTMENT"), true);
  for (const right of catalogue) {
    assert.equal(hasRight(moduleOnlyAccess, "DEPARTMENT", right.action), false);
    assert.equal(
      canAccessModuleData(moduleOnlyAccess, "DEPARTMENT", right.action),
      false
    );
  }

  for (const right of catalogue) {
    const actionOnlyAccess = {
      ...moduleOnlyAccess,
      moduleGrants: [],
      grants: [right],
    };
    assert.equal(hasModuleAccess(actionOnlyAccess, "DEPARTMENT"), true);
    assert.equal(hasRight(actionOnlyAccess, "DEPARTMENT", right.action), true);
    for (const otherRight of catalogue) {
      if (otherRight === right) continue;
      assert.equal(
        hasRight(actionOnlyAccess, "DEPARTMENT", otherRight.action),
        false
      );
    }
  }

  for (const role of ["Admin", "Superadmin"]) {
    const implicitAccess = {
      role,
      catalogue,
      grants: [],
      moduleGrants: [],
    };
    assert.equal(hasModuleAccess(implicitAccess, "DEPARTMENT"), true);
    for (const right of catalogue) {
      assert.equal(
        canAccessModuleData(implicitAccess, "DEPARTMENT", right.action),
        true
      );
    }
  }
});

test("HR submodules use independent HR and Department module access", () => {
  const catalogue = [
    { id: "job", module: "HR", action: "ADD_JOB" },
    { id: "department", module: "DEPARTMENT", action: "ADD_DEPARTMENT" },
  ];
  const hrOnly = {
    role: "User",
    catalogue,
    grants: [
      { module: "HR", action: "VIEW_JOB_HISTORY" },
    ],
    moduleGrants: ["HR"],
  };
  const departmentOnly = {
    role: "User",
    catalogue,
    grants: [],
    moduleGrants: ["DEPARTMENT"],
  };

  assert.deepEqual(
    getAccessibleHRSubmodules(hrOnly).map((submodule) => submodule.slug),
    ["employees", "jobs"]
  );
  assert.deepEqual(
    getAccessibleHRSubmodules({ ...hrOnly, grants: [] }).map(
      (submodule) => submodule.slug
    ),
    ["employees", "jobs"]
  );
  assert.equal(hasModuleAccess(hrOnly, "DEPARTMENT"), false);
  assert.deepEqual(
    getAccessibleHRSubmodules(departmentOnly).map((submodule) => submodule.slug),
    []
  );
  assert.equal(hasModuleAccess(departmentOnly, "HR"), false);
  assert.deepEqual(
    HR_SUBMODULES.map((submodule) => submodule.slug),
    ["employees", "jobs"]
  );

  for (const role of ["Admin", "Superadmin"]) {
    assert.deepEqual(
      getAccessibleHRSubmodules({
        role,
        catalogue: catalogue.filter((right) => right.module !== "DEPARTMENT"),
        grants: [],
        moduleGrants: [],
      }).map((submodule) => submodule.slug),
      ["employees", "jobs"]
    );
    assert.equal(hasModuleAccess({
      role,
      catalogue: [],
      grants: [],
      moduleGrants: [],
    }, "DEPARTMENT"), true);
    assert.equal(hasRight({
      role,
      catalogue: [],
      grants: [],
      moduleGrants: [],
    }, "DEPARTMENT", "ADD_DEPARTMENT"), true);
  }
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
    routeRequirement("/dashboard/sales/new", "GET"),
    { module: "SALES", action: "ADD_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/sales/TR000001/edit", "GET"),
    { module: "SALES", action: "EDIT_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/sales/TR000001", "GET"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/sales/TR000001", "HEAD"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/sales/TR000001", "POST"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/api/sales", "GET"),
    { module: "SALES", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales", "POST"),
    { module: "SALES", action: "ADD_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/sales/balances", "GET"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/balances", "GET"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/balances", "POST"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/options", "GET"),
    { module: "SALES", action: "ADD_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/options", "POST"),
    { module: "SALES", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/options", "HEAD"),
    { module: "SALES", action: "ADD_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001", "GET"),
    { module: "SALES", action: "EDIT_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001", "PUT"),
    { module: "SALES", action: "EDIT_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001", "DELETE"),
    { module: "SALES", action: "DELETE_SALE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001", "PATCH"),
    {
      module: "SALES",
      action: "DELETE_SALE",
      adminOnly: true,
      unsupported: false,
    }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/details/P-001", "PATCH"),
    {
      module: "SALES",
      action: "DELETE_SALE_DETAIL",
      adminOnly: true,
      unsupported: false,
    }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/details/P-001", "PUT"),
    { module: "SALES", action: "EDIT_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/details/P-001", "DELETE"),
    { module: "SALES", action: "DELETE_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/details", "GET"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments", "GET"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments", "HEAD"),
    { module: "SALES", action: "VIEW_SALE_DETAIL", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments", "POST"),
    { module: "SALES", adminOnly: true, unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments/OR000001", "PUT"),
    { module: "SALES", adminOnly: true, unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments/OR000001", "DELETE"),
    { module: "SALES", adminOnly: true, unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments/OR000001", "PATCH"),
    { module: "SALES", adminOnly: true, unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments/OR000001", "GET"),
    { module: "SALES", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/payments", "DELETE"),
    { module: "SALES", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/api/sales/TR000001/unmapped", "GET"),
    { module: "SALES", unsupported: true }
  );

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

  assert.deepEqual(
    routeRequirement("/api/departments", "GET"),
    { module: "DEPARTMENT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/departments", "POST"),
    { module: "DEPARTMENT", action: "ADD_DEPARTMENT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/departments", "PUT"),
    { module: "DEPARTMENT", action: "EDIT_DEPARTMENT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/departments/D01", "DELETE"),
    { module: "DEPARTMENT", action: "DELETE_DEPARTMENT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/departments/D01", "PATCH"),
    {
      module: "DEPARTMENT",
      action: "DELETE_DEPARTMENT",
      adminOnly: true,
      unsupported: false,
    }
  );

  assert.equal(routeRequirement("/api/admin/users", "GET"), null);
});

test("HR parent and submodule page routes require their independent module access", () => {
  assert.deepEqual(
    routeRequirement("/dashboard/human-resources", "GET"),
    { module: "HR", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/employees", "GET"),
    { module: "HR", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/jobs", "GET"),
    { module: "HR", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/employees", "GET"),
    { module: "HR", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/employees", "POST"),
    { module: "HR", action: "ADD_EMPLOYEE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/employees/E-001", "PUT"),
    { module: "HR", action: "EDIT_EMPLOYEE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/employees/E-001", "DELETE"),
    { module: "HR", action: "DELETE_EMPLOYEE", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/employees/E-001", "PATCH"),
    {
      module: "HR",
      action: "DELETE_EMPLOYEE",
      adminOnly: true,
      unsupported: false,
    }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/departments", "GET"),
    { module: "DEPARTMENT", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/employees", "POST"),
    { module: "HR", unsupported: true }
  );
  assert.deepEqual(
    routeRequirement("/dashboard/human-resources", "POST"),
    { module: "HR", unsupported: true }
  );
});

test("Job History rights are independent for Users and implicit for administrators", () => {
  const catalogue = [
    "VIEW_JOB_HISTORY",
    "ADD_JOB_HISTORY",
    "EDIT_JOB_HISTORY",
    "DELETE_JOB_HISTORY",
  ].map((action) => ({ id: action, module: "HR", action }));
  const user = {
    role: "User",
    catalogue,
    grants: [
      { module: "HR", action: "VIEW_JOB_HISTORY" },
      { module: "HR", action: "ADD_JOB_HISTORY" },
    ],
  };
  for (const action of [
    "VIEW_JOB_HISTORY",
    "ADD_JOB_HISTORY",
    "EDIT_JOB_HISTORY",
    "DELETE_JOB_HISTORY",
  ]) {
    assert.equal(
      hasJobHistoryRight(user, action),
      action === "VIEW_JOB_HISTORY" || action === "ADD_JOB_HISTORY"
    );
    assert.equal(
      canAccessJobHistoryData(user, action),
      action === "VIEW_JOB_HISTORY" || action === "ADD_JOB_HISTORY"
    );
    for (const role of ["Admin", "Superadmin"]) {
      const access = { role, catalogue, grants: [], moduleGrants: [] };
      assert.equal(hasJobHistoryRight(access, action), true);
      assert.equal(canAccessJobHistoryData(access, action), true);
    }
  }
  assert.equal(hasJobHistoryRight(user), true);
  const userWithoutRights = {
    role: "User",
    catalogue,
    grants: [],
    moduleGrants: [],
  };
  assert.equal(hasJobHistoryRight(userWithoutRights), false);
  assert.equal(
    hasJobHistoryRight(userWithoutRights, "VIEW_JOB_HISTORY"),
    false
  );
  assert.equal(hasJobHistoryRight(userWithoutRights, "UNKNOWN"), false);
});

test("Job History routes map each mutation to its existing right and guard restore", () => {
  assert.deepEqual(
    routeRequirement("/api/job-history/options", "GET"),
    { module: "HR", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/job-history", "GET"),
    { module: "HR", action: "VIEW_JOB_HISTORY", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/job-history", "POST"),
    { module: "HR", action: "ADD_JOB_HISTORY", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/job-history/E001/J001/2024-01-01", "PUT"),
    { module: "HR", action: "EDIT_JOB_HISTORY", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/job-history/E001/J001/2024-01-01", "DELETE"),
    { module: "HR", action: "DELETE_JOB_HISTORY", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/job-history/E001/J001/2024-01-01", "PATCH"),
    {
      module: "HR",
      action: "DELETE_JOB_HISTORY",
      adminOnly: true,
      unsupported: false,
    }
  );
});

test("module catalogue entries do not expose direct business-table bindings", () => {
  assert.deepEqual(MODULES.map((entry) => entry.code), ["CUSTOMER", "PRODUCT", "HR", "SALES", "REPORTS", "DEPARTMENT"]);
  for (const entry of MODULES) {
    assert.equal(Object.hasOwn(entry, "table"), false, entry.code);
    assert.equal(Object.hasOwn(entry, "stat"), false, entry.code);
  }
});

test("Admin and Superadmin access every catalogued report", () => {
  const catalogue = [
    ...REPORTS.map((report) => ({
      id: report.slug,
      module: "REPORTS",
      action: report.action,
    })),
    { id: "job-history-view", module: "HR", action: "VIEW_JOB_HISTORY" },
  ];

  for (const role of ["Admin", "Superadmin"]) {
    const access = { role, catalogue, grants: [], moduleGrants: [] };
    assert.deepEqual(
      getAccessibleReports(access).map((report) => report.slug),
      REPORTS.map((report) => report.slug)
    );
    assert.equal(hasModuleAccess(access, "REPORTS"), true);
  }
});

test("Users need only the matching Reports right", () => {
  const catalogue = REPORTS.map((report) => ({
    id: report.slug,
    module: "REPORTS",
    action: report.action,
  }));

  const userWith = (grants) => ({
    role: "User",
    catalogue,
    grants,
    moduleGrants: [],
  });

  for (const report of REPORTS) {
    const access = userWith([{
      id: report.slug,
      module: "REPORTS",
      action: report.action,
    }]);

    assert.deepEqual(
      getAccessibleReports(access).map((item) => item.slug),
      [report.slug]
    );
    assert.equal(canAccessReport(access, report.slug), true);

    for (const otherReport of REPORTS.filter(
      (item) => item.slug !== report.slug
    )) {
      assert.equal(canAccessReport(access, otherReport.slug), false);
    }
  }

  const reportOnly = userWith([{
    id: "employee-job-history",
    module: "REPORTS",
    action: "EMPLOYEE_JOB_HISTORY",
  }]);

  assert.equal(canAccessReport(reportOnly, "employee-job-history"), true);
  assert.deepEqual(
    getAccessibleReports(reportOnly).map((item) => item.slug),
    ["employee-job-history"]
  );
  assert.equal(
    canAccessJobHistoryData(reportOnly, "VIEW_JOB_HISTORY"),
    false
  );
});

test("Report page and API routes use their existing report action", () => {
  assert.deepEqual(
    routeRequirement("/dashboard/reports/product-master-list", "GET"),
    { module: "REPORTS", action: "PRODUCT_MASTER_LIST", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/reports/employee-job-history", "GET"),
    { module: "REPORTS", action: "EMPLOYEE_JOB_HISTORY", unsupported: false }
  );
  assert.deepEqual(
    routeRequirement("/api/reports/active-employees", "POST"),
    { module: "REPORTS", action: "ACTIVE_EMPLOYEES", unsupported: true }
  );
  for (const report of REPORTS.filter((item) =>
    ["top-customers", "top-products", "top-sales"].includes(item.slug)
  )) {
    for (const prefix of ["/dashboard/reports", "/api/reports"]) {
      assert.deepEqual(
        routeRequirement(`${prefix}/${report.slug}`, "GET"),
        { module: "REPORTS", action: report.action, unsupported: false }
      );
      assert.deepEqual(
        routeRequirement(`${prefix}/${report.slug}`, "POST"),
        { module: "REPORTS", action: report.action, unsupported: true }
      );
    }
  }
});

test("Top reports require their own active Reports catalogue right", () => {
  for (const report of REPORTS.filter((item) =>
    ["top-customers", "top-products", "top-sales"].includes(item.slug)
  )) {
    const assigned = {
      id: report.slug,
      module: "REPORTS",
      action: report.action,
    };
    const user = {
      role: "User",
      catalogue: [assigned],
      grants: [assigned],
      moduleGrants: [],
    };
    assert.equal(canAccessReport(user, report.slug), true);

    const withoutGrant = { ...user, grants: [] };
    assert.equal(canAccessReport(withoutGrant, report.slug), false);

    const inactiveCatalogue = {
      ...user,
      catalogue: [],
    };
    for (const role of ["User", "Admin", "Superadmin"]) {
      assert.equal(
        canAccessReport({ ...inactiveCatalogue, role }, report.slug),
        false
      );
    }

    for (const other of REPORTS.filter((item) => item.slug !== report.slug)) {
      assert.equal(canAccessReport(user, other.slug), false);
    }
  }
});

test("dashboard sidebar props exclude server-only access clients and identity data", () => {
  const admin = {};
  admin.self = admin;
  const access = {
    role: "Superadmin",
    firstName: "Ada",
    lastName: "Hope",
    catalogue: [{ module: "REPORTS", action: "TOP_SALES" }],
    grants: [],
    moduleGrants: [],
    admin,
    authUserId: "auth-user-id",
  };

  assert.deepEqual(getDashboardSidebarAccess(access), {
    role: "Superadmin",
    firstName: "Ada",
    lastName: "Hope",
    catalogue: [{ module: "REPORTS", action: "TOP_SALES" }],
    grants: [],
    moduleGrants: [],
  });
});
