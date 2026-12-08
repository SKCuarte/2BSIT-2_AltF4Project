import assert from "node:assert/strict";
import { test } from "node:test";
import {
  generateTemporaryPassword,
  getAdminProvisioningAccess,
  provisionRegularUser as provisionRegularUserWithRedirect,
  validateProvisioningInput,
} from "./admin-provisioning.mjs";

const provisionRegularUser = (admin, input) =>
  provisionRegularUserWithRedirect(
    admin,
    input,
    "http://localhost:3000/auth/verify-email"
  );

function createQueryMock(responses, schemaResponses = []) {
  const calls = [];

  return {
    calls,
    from(table) {
      const call = { table, filters: [] };
      calls.push(call);

      const query = {
        select(columns) {
          call.columns = columns;
          return query;
        },
        insert(values) {
          call.insert = values;
          return query;
        },
        limit() {
          calls.pop();
          return Promise.resolve(
            schemaResponses.shift() ?? { error: null }
          );
        },
        eq(column, value) {
          call.filters.push([column, value]);
          return query;
        },
        maybeSingle() {
          return Promise.resolve(responses.shift());
        },
        then(resolve, reject) {
          return Promise.resolve(responses.shift()).then(resolve, reject);
        },
      };

      return query;
    },
  };
}

function authorizationAdmin(role, account = {}) {
  return createQueryMock([
    {
      data: {
        role_id: 2,
        is_blocked: false,
        approval_status: "Approved",
        status: "Active",
        ...account,
      },
      error: null,
    },
    { data: { name: role }, error: null },
  ]);
}

test("temporary passwords are random URL-safe strings", () => {
  const first = generateTemporaryPassword();
  const second = generateTemporaryPassword();

  assert.match(first, /^[A-Za-z0-9_-]{32}$/);
  assert.notEqual(first, second);
});

test("provisioning input is normalized and bounded", () => {
  assert.deepEqual(
    validateProvisioningInput({
      firstName: "  Ana ",
      lastName: " Dela Cruz ",
      email: " ANA@example.com ",
    }),
    {
      firstName: "Ana",
      lastName: "Dela Cruz",
      email: "ana@example.com",
    }
  );

  assert.equal(
    validateProvisioningInput({
      firstName: "A".repeat(101),
      lastName: "User",
      email: "ana@example.com",
    }),
    null
  );
});

test("only approved, unblocked Admins and Superadmins may provision", async () => {
  const admin = createQueryMock([
    {
      data: {
        role_id: 2,
        is_blocked: false,
        approval_status: "Approved",
        status: "Active",
      },
      error: null,
    },
    { data: { name: "Admin" }, error: null },
  ]);

  assert.deepEqual(
    await getAdminProvisioningAccess(admin, {
      id: "auth-1",
      app_metadata: {},
    }),
    {
      status: "allowed",
      roleName: "Admin",
    }
  );

  assert.equal(
    admin.calls[0].columns,
    "id, first_name, last_name, role_id, is_blocked, approval_status, status"
  );

  assert.equal(admin.calls[1].table, "role");

  assert.deepEqual(admin.calls[1].filters, [
    ["id", 2],
    ["status", "Active"],
  ]);

  const pending = createQueryMock([
    {
      data: {
        role_id: 2,
        is_blocked: false,
        approval_status: "Pending",
        status: "Active",
      },
      error: null,
    },
  ]);

  assert.deepEqual(
    await getAdminProvisioningAccess(pending, {
      id: "auth-1",
      app_metadata: {},
    }),
    {
      status: "forbidden",
    }
  );

  assert.equal(pending.calls.length, 1);

  const inactive = createQueryMock([
    {
      data: {
        role_id: 2,
        is_blocked: false,
        approval_status: "Approved",
        status: "Inactive",
      },
      error: null,
    },
  ]);

  assert.deepEqual(
    await getAdminProvisioningAccess(inactive, {
      id: "auth-1",
      app_metadata: {},
    }),
    {
      status: "forbidden",
    }
  );
});

test("authorizes an active Admin through a text role column", async () => {
  const admin = createQueryMock(
    [
      {
        data: {
          role: "Admin",
          is_blocked: false,
          approval_status: "Approved",
          status: "Active",
        },
        error: null,
      },
    ],
    [
      { error: { code: "42703" } },
      { error: null },
      { error: null },
    ]
  );

  assert.deepEqual(
    await getAdminProvisioningAccess(admin, {
      id: "auth-1",
      app_metadata: {},
    }),
    {
      status: "allowed",
      roleName: "Admin",
    }
  );

  assert.equal(
    admin.calls[0].columns,
    "id, first_name, last_name, role, is_blocked, approval_status, status"
  );

  assert.equal(admin.calls.length, 1);
});

test("fails closed when neither supported role column is available", async () => {
  const admin = createQueryMock(
    [],
    [
      { error: { code: "42703" } },
      { error: { code: "42703" } },
    ]
  );

  assert.deepEqual(
    await getAdminProvisioningAccess(admin, {
      id: "auth-1",
      app_metadata: {},
    }),
    {
      status: "unavailable",
    }
  );

  assert.equal(admin.calls.length, 0);
});

test("does not retry a role-column fallback for unrelated account errors", async () => {
  const admin = createQueryMock(
    [
      { data: null, error: { code: "42501" } },
    ],
    [
      { error: null },
      { error: null },
    ]
  );

  assert.deepEqual(
    await getAdminProvisioningAccess(admin, {
      id: "auth-1",
      app_metadata: {},
    }),
    {
      status: "unavailable",
    }
  );

  assert.equal(admin.calls.length, 1);
});

test("reports the verified role without granting regular Users admin access", async () => {
  const admin = createQueryMock([
    {
      data: {
        role_id: 3,
        is_blocked: false,
        approval_status: "Approved",
        status: "Active",
      },
      error: null,
    },
    { data: { name: "User" }, error: null },
  ]);

  assert.deepEqual(
    await getAdminProvisioningAccess(admin, {
      id: "auth-user",
      app_metadata: {},
    }),
    {
      status: "forbidden",
      roleName: "User",
    }
  );
});

test("admin authorization denies password setup accounts and preserves completed setup access", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    const pendingSetup = authorizationAdmin(role);

    assert.deepEqual(
      await getAdminProvisioningAccess(pendingSetup, {
        id: "auth-1",
        app_metadata: { must_change_password: true },
      }),
      { status: "forbidden" }
    );

    assert.equal(pendingSetup.calls.length, 0);

    const completedSetup = authorizationAdmin(role);

    assert.deepEqual(
      await getAdminProvisioningAccess(completedSetup, {
        id: "auth-1",
        app_metadata: { must_change_password: false },
      }),
      {
        status: "allowed",
        roleName: role,
      }
    );

    assert.deepEqual(
      completedSetup.calls[0].filters,
      [["auth_user_id", "auth-1"]]
    );
  }
});

test("completed password setup does not bypass approval, block or active status checks", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    for (const account of [
      { approval_status: "Pending" },
      { approval_status: "Rejected" },
      { is_blocked: true },
      { status: "Inactive" },
    ]) {
      const admin = authorizationAdmin(role, account);

      assert.deepEqual(
        await getAdminProvisioningAccess(admin, {
          id: "auth-1",
          app_metadata: { must_change_password: false },
        }),
        { status: "forbidden" }
      );
    }
  }
});

test("admin authorization fails closed when verified Auth metadata is missing", async () => {
  const admin = authorizationAdmin("Admin");

  assert.deepEqual(
    await getAdminProvisioningAccess(admin, {
      id: "auth-1",
      app_metadata: null,
    }),
    { status: "unavailable" }
  );

  assert.equal(admin.calls.length, 0);
});

test("creates a Pending regular user with a first-login password marker", async () => {
  const admin = createQueryMock([
    { data: { id: 3 }, error: null },
    { data: null, error: null },
  ]);

  admin.auth = {
    admin: {
      async createUser(user) {
        admin.createdUser = user;

        return {
          data: { user: { id: "new-auth-user" } },
          error: null,
        };
      },

      async inviteUserByEmail(email, options) {
        admin.invitation = { email, options };

        return {
          data: { user: { id: "new-auth-user" } },
          error: null,
        };
      },

      async deleteUser() {
        assert.fail("successful profile creation must not delete the Auth user");
      },
    },
  };

  const result = await provisionRegularUser(admin, {
    firstName: "Ana",
    lastName: "User",
    email: "ana@example.com",
  });

  assert.equal(result.ok, true);
  assert.match(result.temporaryPassword, /^[A-Za-z0-9_-]{32}$/);

  assert.equal(
    admin.createdUser.app_metadata.must_change_password,
    true
  );

  assert.equal(admin.createdUser.password, result.temporaryPassword);
  assert.equal(admin.createdUser.email_confirm, false);

  assert.deepEqual(admin.invitation, {
    email: "ana@example.com",
    options: {
      redirectTo: "http://localhost:3000/auth/verify-email",
    },
  });

  assert.equal(admin.calls[0].table, "role");
  assert.equal(admin.calls[0].columns, "id");

  assert.deepEqual(admin.calls[0].filters, [
    ["name", "User"],
    ["status", "Active"],
  ]);

  assert.equal(admin.calls[1].table, "app_user");
  assert.equal(admin.calls[1].insert.role_id, 3);
  assert.equal("role" in admin.calls[1].insert, false);
  assert.equal(admin.calls[1].insert.approval_status, "Pending");
  assert.equal("status" in admin.calls[1].insert, false);
  assert.equal(admin.calls[1].insert.auth_user_id, "new-auth-user");
});

test("creates Pending regular users using the live-schema text role column", async () => {
  const admin = createQueryMock(
    [
      { data: null, error: null },
    ],
    [
      { error: { code: "42703" } },
      { error: null },
      { error: null },
    ]
  );

  admin.auth = {
    admin: {
      async createUser() {
        return {
          data: { user: { id: "new-auth-user" } },
          error: null,
        };
      },

      async inviteUserByEmail() {
        return {
          data: { user: { id: "new-auth-user" } },
          error: null,
        };
      },

      async deleteUser() {
        assert.fail("successful profile creation must not delete the Auth user");
      },
    },
  };

  const result = await provisionRegularUser(admin, {
    firstName: "Ana",
    lastName: "User",
    email: "ana@example.com",
  });

  assert.equal(result.ok, true);

  assert.equal(admin.calls[0].table, "app_user");
  assert.equal(admin.calls[0].insert.role, "User");
  assert.equal("role_id" in admin.calls[0].insert, false);
  assert.equal(admin.calls[0].insert.approval_status, "Pending");
});

test("invitation failure does not report success or delete the pending account", async (t) => {
  t.mock.method(console, "error", () => {});

  const admin = createQueryMock([
    { data: { id: 3 }, error: null },
    { data: null, error: null },
  ]);

  admin.auth = {
    admin: {
      createUser: async () => ({
        data: { user: { id: "new-auth-user" } },
        error: null,
      }),

      inviteUserByEmail: async () => ({
        data: { user: null },
        error: { code: "email_failed" },
      }),

      deleteUser: async () => {
        assert.fail("pending profile must be retained");
      },
    },
  };

  const result = await provisionRegularUser(admin, {
    firstName: "Ana",
    lastName: "User",
    email: "ana@example.com",
  });

  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
  assert.match(result.error, /verification invitation failed/i);
});

test("does not delete an existing Auth account when creation is rejected", async () => {
  const admin = createQueryMock([
    { data: { id: 3 }, error: null },
  ]);

  admin.auth = {
    admin: {
      async createUser() {
        return {
          data: { user: null },
          error: { code: "already_exists" },
        };
      },

      async deleteUser() {
        assert.fail("must not delete an account that predates this attempt");
      },
    },
  };

  const originalError = console.error;
  console.error = () => {};

  try {
    const result = await provisionRegularUser(admin, {
      firstName: "Ana",
      lastName: "User",
      email: "ana@example.com",
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 400);
    assert.equal(admin.calls.length, 1);
  } finally {
    console.error = originalError;
  }
});

test("removes the newly created Auth user if profile insertion fails", async () => {
  const admin = createQueryMock([
    { data: { id: 3 }, error: null },
    { data: null, error: { code: "insert_failed" } },
  ]);

  const deletedIds = [];

  admin.auth = {
    admin: {
      async createUser() {
        return {
          data: { user: { id: "new-auth-user" } },
          error: null,
        };
      },

      async deleteUser(id) {
        deletedIds.push(id);
        return { error: null };
      },
    },
  };

  const originalError = console.error;
  console.error = () => {};

  let result;

  try {
    result = await provisionRegularUser(admin, {
      firstName: "Ana",
      lastName: "User",
      email: "ana@example.com",
    });
  } finally {
    console.error = originalError;
  }

  assert.equal(result.ok, false);
  assert.equal(result.status, 503);
  assert.deepEqual(deletedIds, ["new-auth-user"]);
});

test("reports administrator intervention if profile save and Auth cleanup both fail", async () => {
  const admin = createQueryMock([
    { data: { id: 3 }, error: null },
    { data: null, error: { code: "insert_failed" } },
  ]);

  admin.auth = {
    admin: {
      async createUser() {
        return {
          data: { user: { id: "new-auth-user" } },
          error: null,
        };
      },

      async deleteUser() {
        return { error: { code: "delete_failed" } };
      },
    },
  };

  const originalError = console.error;
  const logged = [];

  console.error = (...args) => logged.push(args);

  try {
    const result = await provisionRegularUser(admin, {
      firstName: "Ana",
      lastName: "User",
      email: "ana@example.com",
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 503);
    assert.match(result.error, /administrator must investigate/i);
    assert.equal(logged.length, 2);
    assert.equal(JSON.stringify(logged).includes("ana@example.com"), false);
    assert.equal(JSON.stringify(logged).includes("password"), false);
  } finally {
    console.error = originalError;
  }
});

test("does not create an account when the active User role cannot be resolved", async () => {
  const admin = createQueryMock([
    { data: null, error: null },
  ]);

  admin.auth = {
    admin: {
      async createUser() {
        assert.fail("must not create an Auth user without the User role");
      },
    },
  };

  const originalError = console.error;
  console.error = () => {};

  try {
    const result = await provisionRegularUser(admin, {
      firstName: "Ana",
      lastName: "User",
      email: "ana@example.com",
    });

    assert.equal(result.ok, false);
    assert.equal(result.status, 503);
    assert.equal(admin.calls.length, 1);
  } finally {
    console.error = originalError;
  }
});