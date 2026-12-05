import assert from "node:assert/strict";
import { test } from "node:test";
import {
  canManageRole,
  decideUserApproval,
  getManagedAccountStatus,
  getVisibleManagedRoles,
  listPendingUserApprovals,
  listManagedUsers,
  updateManagedUser,
  validateUserChanges,
  validateUserListQuery,
} from "./user-management.mjs";

function createAdminMock(responses) {
  const calls = [];
  return {
    calls,
    rpc(name, args) {
      calls.push({ rpc: name, args });
      const response = responses.shift();
      if (
        [
          "approve_user_registration_with_notification",
          "reject_user_registration_with_notification",
        ].includes(name) &&
        response?.data
      ) {
        return Promise.resolve({
          ...response,
          data: { ...response.data, event_id: args.p_event_id },
        });
      }
      return Promise.resolve(response);
    },
    from(table) {
      const call = { table, filters: [] };
      calls.push(call);
      const query = {
        select(columns, options) {
          call.columns = columns;
          call.options = options;
          return query;
        },
        limit(value) {
          call.limit = value;
          return query;
        },
        eq(column, value) {
          call.filters.push(["eq", column, value]);
          return query;
        },
        neq(column, value) {
          call.filters.push(["neq", column, value]);
          return query;
        },
        in(column, values) {
          call.filters.push(["in", column, values]);
          return query;
        },
        not(column, operator, value) {
          call.filters.push(["not", column, operator, value]);
          return query;
        },
        or(value) {
          call.or = value;
          return query;
        },
        order(column, options) {
          call.order = [column, options];
          return query;
        },
        range(start, end) {
          call.range = [start, end];
          return query;
        },
        update(values) {
          call.update = values;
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

async function decideWithApprovalSecret(admin, id, action) {
  const previous = process.env.APPROVAL_SETUP_TOKEN_SECRET;
  process.env.APPROVAL_SETUP_TOKEN_SECRET = "test-approval-secret-".padEnd(32, "x");
  try {
    return await decideUserApproval(admin, id, action);
  } finally {
    if (previous === undefined) delete process.env.APPROVAL_SETUP_TOKEN_SECRET;
    else process.env.APPROVAL_SETUP_TOKEN_SECRET = previous;
  }
}

function canonicalSchemaResponses() {
  return [
    { data: null, error: null },
    { data: null, error: null },
    { data: null, error: { code: "42703" } },
    { data: null, error: null },
  ];
}

test("Admin can view Admin and User accounts but manage only Users", () => {
  assert.deepEqual(getVisibleManagedRoles("Admin"), ["User", "Admin"]);
  assert.equal(canManageRole("Admin", "User"), true);
  assert.equal(canManageRole("Admin", "Admin"), false);
  assert.equal(canManageRole("Admin", "Superadmin"), false);
});

test("Superadmin can view and edit all roles", () => {
  assert.deepEqual(getVisibleManagedRoles("Superadmin"), ["User", "Admin", "Superadmin"]);
  assert.equal(canManageRole("Superadmin", "User"), true);
  assert.equal(canManageRole("Superadmin", "Admin"), true);
  assert.equal(canManageRole("Superadmin", "Superadmin"), true);
  assert.equal(canManageRole("User", "User"), false);
});

test("account status reflects blocked, inactive, approval, then active state", () => {
  assert.equal(
    getManagedAccountStatus({
      is_blocked: true,
      status: "Active",
      approval_status: "Approved",
    }),
    "Blocked"
  );
  assert.equal(
    getManagedAccountStatus({
      is_blocked: false,
      status: "Inactive",
      approval_status: "Approved",
    }),
    "Inactive"
  );
  assert.equal(
    getManagedAccountStatus({
      is_blocked: false,
      status: "Active",
      approval_status: "Pending",
    }),
    "Pending"
  );
});

test("user list query validates role, status, search length, and pagination", () => {
  assert.deepEqual(
    validateUserListQuery({
      search: "  Ana User ",
      role: "User",
      status: "Active",
      page: "2",
      pageSize: "50",
    }),
    {
      search: "Ana User",
      role: "User",
      status: "Active",
      page: 2,
      pageSize: 50,
    }
  );
  assert.equal(validateUserListQuery({ role: "Superadmin" }).role, "Superadmin");
  assert.equal(
    validateUserListQuery({ status: "Approved" }),
    null
  );
  assert.equal(
    validateUserListQuery({ pageSize: 101 }),
    null
  );
  assert.equal(
    validateUserListQuery({ search: "x".repeat(101) }),
    null
  );
});

test("edit accepts only bounded names or an explicit block toggle", () => {
  assert.deepEqual(
    validateUserChanges({ firstName: " Ana ", lastName: " User " }),
    { type: "profile", firstName: "Ana", lastName: "User" }
  );
  assert.deepEqual(validateUserChanges({ isBlocked: true }), {
    type: "block",
    isBlocked: true,
  });
  assert.equal(
    validateUserChanges({ firstName: "Ana", lastName: "User", role: "Admin" }),
    null
  );
  assert.equal(
    validateUserChanges({ firstName: "Ana", lastName: "User", email: "x@y.z" }),
    null
  );
  assert.equal(validateUserChanges({ isBlocked: "true" }), null);
  assert.deepEqual(validateUserChanges({ role: "Admin" }), {
    type: "role",
    role: "Admin",
  });
  assert.deepEqual(validateUserChanges({ role: "Superadmin" }), {
    type: "role",
    role: "Superadmin",
  });
});

test("directory Pending filters are denied for every actor", async () => {
  for (const actor of ["Admin", "Superadmin", "User"]) {
    const admin = createAdminMock([]);
    const result = await listManagedUsers(admin, actor, {
      search: "pending", status: "Pending",
    });
    assert.deepEqual(result, { status: "forbidden" });
    assert.deepEqual(admin.calls, []);
  }
});

test("Admin listing filters protected roles and Pending before count, search, and pagination", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: [{ id: 2, name: "Admin" }, { id: 3, name: "User" }], error: null },
    { data: [
      { id: 2, first_name: "Admin", last_name: "Account", email: "a@example.invalid",
        role_id: 2, is_blocked: false, approval_status: "Approved", status: "Active" },
      { id: 3, first_name: "Approved", last_name: "User", email: "u@example.invalid",
        role_id: 3, is_blocked: false, approval_status: "Approved", status: "Active" },
      { id: 4, first_name: "Pending", last_name: "User", email: "p@example.invalid",
        role_id: 3, is_blocked: false, approval_status: "Pending", status: "Active" },
    ], count: 2, error: null },
  ]);
  const result = await listManagedUsers(admin, "Admin", { search: "User", page: 2, pageSize: 1 });
  assert.equal(result.status, "ok");
  assert.deepEqual(result.users.map((user) => user.id), ["2", "3"]);
  const query = admin.calls[5];
  assert.deepEqual(query.filters.slice(0, 2), [
    ["in", "role_id", [2, 3]], ["neq", "approval_status", "Pending"],
  ]);
  assert.deepEqual(query.range, [1, 1]);
  assert.match(query.or, /User/);

  for (const options of [{ role: "Superadmin" }, { status: "Pending" }]) {
    const isolated = createAdminMock([]);
    assert.equal((await listManagedUsers(isolated, "Admin", options)).status, "forbidden");
    assert.deepEqual(isolated.calls, []);
  }
  assert.equal(validateUserListQuery({ page: String(Number.MAX_SAFE_INTEGER), pageSize: 100 }), null);
});

test("Admin can edit and block an approved User, but not a pending User", async () => {
  for (const changes of [{ firstName: "New", lastName: "Name" }, { isBlocked: true }, { isBlocked: false }]) {
    const admin = createAdminMock([
      ...canonicalSchemaResponses(), { data: { id: 3 }, error: null },
      { data: { id: 7, role_id: 3, approval_status: "Approved", is_blocked: false, status: "Active" }, error: null },
      { data: { name: "User" }, error: null }, { data: { id: 7 }, error: null },
    ]);
    assert.equal((await updateManagedUser(admin, "Admin", "7", changes)).status, "ok");
    const update = admin.calls.find((call) => call.update);
    assert.ok(update.filters.some((filter) => filter[0] === "neq" && filter[1] === "approval_status"));
  }
  const admin = createAdminMock([
    ...canonicalSchemaResponses(), { data: { id: 3 }, error: null },
    { data: { id: 7, role_id: 3, approval_status: "Pending" }, error: null },
  ]);
  assert.equal((await updateManagedUser(admin, "Admin", "7", { isBlocked: true })).status, "not_found");
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("Superadmin list query includes all account roles", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    {
      data: [
        { id: 3, name: "User" },
        { id: 2, name: "Admin" },
        { id: 1, name: "Superadmin" },
      ],
      error: null,
    },
    { data: [], count: 0, error: null },
  ]);

  const result = await listManagedUsers(admin, "Superadmin", {
    search: "",
    role: "",
    status: "",
    page: 1,
    pageSize: 25,
  });

  assert.equal(result.status, "ok");
  assert.deepEqual(admin.calls[4].filters.at(-1), [
    "in",
    "name",
    ["User", "Admin", "Superadmin"],
  ]);
  assert.deepEqual(admin.calls[5].filters[0], [
    "in",
    "role_id",
    [3, 2, 1],
  ]);
  assert.deepEqual(admin.calls[5].filters[1], [
    "neq",
    "approval_status",
    "Pending",
  ]);
});

test("Superadmin directory excludes Pending users before count and pagination", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: [{ id: 3, name: "User" }, { id: 2, name: "Admin" }], error: null },
    { data: [
      {
        id: 41, first_name: "Approved", last_name: "User", email: "approved@example.invalid",
        role_id: 3, is_blocked: false, approval_status: "Approved", status: "Active",
        stamp: "2026-11-05",
      },
      {
        id: 42, first_name: "Pending", last_name: "User", email: "pending@example.invalid",
        role_id: 3, is_blocked: false, approval_status: "Pending", status: "Active",
        stamp: "2026-11-05",
      },
    ], count: 1, error: null },
  ]);
  const result = await listManagedUsers(admin, "Superadmin", {
    search: "", page: 1, pageSize: 1,
  });
  assert.equal(result.status, "ok");
  assert.deepEqual(result.users.map((user) => user.email), ["approved@example.invalid"]);
  assert.deepEqual(admin.calls[5].filters.slice(-1), [
    ["neq", "approval_status", "Pending"],
  ]);
  assert.deepEqual(admin.calls[5].range, [0, 0]);
});

test("pending approvals list includes verified and unverified Pending User accounts", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    {
      data: [
        {
          id: 789,
          first_name: "Ana",
          last_name: "User",
          email: "ana@example.com",
          email_verified_at: null,
          role_id: 3,
          approval_status: "Pending",
          is_blocked: false,
          status: "Active",
        },
        {
          id: 790,
          first_name: "Bea",
          last_name: "Verified",
          email: "bea@example.com",
          email_verified_at: "2026-12-01T00:00:00.000Z",
          role_id: 3,
          approval_status: "Pending",
          is_blocked: false,
          status: "Active",
        },
      ],
      error: null,
    },
  ]);

  const result = await listPendingUserApprovals(admin);

  assert.deepEqual(result, {
    status: "ok",
    approvals: [
      {
        id: "789",
        firstName: "Ana",
        lastName: "User",
        email: "ana@example.com",
        emailVerified: false,
        isBlocked: false,
        role: "User",
      },
      {
        id: "790",
        firstName: "Bea",
        lastName: "Verified",
        email: "bea@example.com",
        emailVerified: true,
        isBlocked: false,
        role: "User",
      },
    ],
  });
  assert.match(admin.calls[5].columns, /email_verified_at/);
  assert.deepEqual(admin.calls[5].filters, [
    ["eq", "role_id", 3],
    ["eq", "approval_status", "Pending"],
  ]);
});

test("approving a verified pending User creates one transactional notification job", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    {
      data: {
        event_id: "371ce88b-35f6-4bbc-a174-e6c29cfedd44",
        was_blocked: false,
      },
      error: null,
    },
  ]);

  const result = await decideWithApprovalSecret(admin, "789", "approve");

  assert.equal(result.status, "ok");
  assert.equal(result.approvalStatus, "Approved");
  assert.equal(result.wasBlocked, false);
  const approvalCall = admin.calls.find(
    (call) => call.rpc === "approve_user_registration_with_notification"
  );
  assert.equal(result.eventId, approvalCall.args.p_event_id);
  assert.equal(approvalCall.args.p_app_user_id, "789");
  assert.match(approvalCall.args.p_token_hash_hex, /^[a-f0-9]{64}$/);
  assert.equal(Object.hasOwn(approvalCall.args, "token"), false);
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("rejecting a pending User atomically creates a notification event", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    { data: { app_user_id: "789", was_blocked: false }, error: null },
  ]);

  const result = await decideUserApproval(admin, "789", "reject");

  assert.equal(result.status, "ok");
  assert.equal(result.approvalStatus, "Rejected");
  assert.equal(result.wasBlocked, false);
  assert.equal(typeof result.eventId, "string");
  const rejectionCall = admin.calls.find(
    (call) => call.rpc === "reject_user_registration_with_notification"
  );
  assert.equal(rejectionCall.args.p_app_user_id, "789");
  assert.equal(rejectionCall.args.p_event_id, result.eventId);
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("rejecting an unverified Pending account creates its own notification event", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    { data: { app_user_id: "789", was_blocked: false }, error: null },
  ]);
  const result = await decideUserApproval(admin, "789", "reject");
  assert.equal(result.status, "ok");
  assert.ok(admin.calls.some(
    (call) => call.rpc === "reject_user_registration_with_notification"
  ));
});

test("an unverified registration can be approved with its setup notification", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    { data: { was_blocked: false }, error: null },
  ]);
  const result = await decideWithApprovalSecret(admin, "789", "approve");
  assert.equal(result.status, "ok");
  assert.equal(result.approvalStatus, "Approved");
  assert.equal(typeof result.eventId, "string");
  assert.equal(admin.calls.some((call) => call.update), false);
  assert.equal(
    admin.calls.filter(
      (call) => call.rpc === "approve_user_registration_with_notification"
    ).length,
    1
  );
});

test("Superadmin can promote an active approved User to Admin", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    {
      data: {
        id: 789,
        role_id: 3,
        auth_user_id: "auth-user",
        approval_status: "Approved",
        is_blocked: false,
        status: "Active",
      },
      error: null,
    },
    { data: { name: "User" }, error: null },
    { data: { id: 1 }, error: null },
    { data: true, error: null },
  ]);

  const result = await updateManagedUser(admin, "Superadmin", "789", {
    role: "Admin",
  }, "actor-auth");

  assert.deepEqual(result, { status: "ok" });
  assert.deepEqual(admin.calls.find((call) => call.rpc), {
    rpc: "change_managed_user_role",
    args: { p_actor_id: "1", p_target_user_id: "789", p_expected_role: "User", p_new_role: "Admin" },
  });
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("Superadmin can demote an active approved Admin to User", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    {
      data: {
        id: 789,
        role_id: 2,
        auth_user_id: "auth-admin",
        approval_status: "Approved",
        is_blocked: false,
        status: "Active",
      },
      error: null,
    },
    { data: { name: "Admin" }, error: null },
    { data: { id: 1 }, error: null },
    { data: true, error: null },
  ]);

  const result = await updateManagedUser(admin, "Superadmin", "789", {
    role: "User",
  }, "actor-auth");

  assert.deepEqual(result, { status: "ok" });
  assert.deepEqual(admin.calls.find((call) => call.rpc).args, {
    p_actor_id: "1", p_target_user_id: "789", p_expected_role: "Admin", p_new_role: "User",
  });
});

test("role changes fail closed when the transactional RPC fails or the target changed", async () => {
  for (const [response, expected] of [
    [{ data: null, error: { code: "PGRST202" } }, { status: "unavailable", code: "PGRST202" }],
    [{ data: null, error: { code: "22023" } }, { status: "unavailable", code: "22023" }],
    [{ data: null, error: { code: "42501" } }, { status: "forbidden" }],
    [{ data: false, error: null }, { status: "conflict" }],
  ]) {
    const admin = createAdminMock([
      ...canonicalSchemaResponses(),
      { data: {
        id: 789, role_id: 3, auth_user_id: "auth-user",
        approval_status: "Approved", is_blocked: false, status: "Active",
      }, error: null },
      { data: { name: "User" }, error: null },
      { data: { id: 1 }, error: null },
      response,
    ]);
    assert.deepEqual(
      await updateManagedUser(admin, "Superadmin", "789", { role: "Superadmin" }, "actor-auth"),
      expected
    );
    assert.equal(admin.calls.some((call) => call.update), false);
  }
});

test("Admin cannot promote a User to Admin", async () => {
  const admin = createAdminMock([]);
  const result = await updateManagedUser(admin, "Admin", "789", {
    role: "Admin",
  });

  assert.deepEqual(result, { status: "forbidden" });
  assert.equal(admin.calls.length, 0);
});

test("Admin can only confirm the User role for an eligible User through the guarded RPC", async () => {
  for (const [response, expected] of [
    [{ data: true, error: null }, { status: "ok" }],
    [{ data: false, error: null }, { status: "conflict" }],
    [{ data: null, error: { code: "42501" } }, { status: "forbidden" }],
  ]) {
    const admin = createAdminMock([
      ...canonicalSchemaResponses(),
      { data: { id: 3 }, error: null },
      { data: {
        id: 789, role_id: 3, approval_status: "Approved", is_blocked: false, status: "Active",
      }, error: null },
      { data: { name: "User" }, error: null },
      { data: { id: 2 }, error: null },
      response,
    ]);
    assert.deepEqual(
      await updateManagedUser(admin, "Admin", "789", { role: "User" }, "actor-auth"),
      expected
    );
    assert.deepEqual(admin.calls.find((call) => call.rpc).args, {
      p_actor_id: "2", p_target_user_id: "789", p_expected_role: "User", p_new_role: "User",
    });
    assert.equal(admin.calls.some((call) => call.update), false);
  }
});

test("Admin cannot assign User to an Admin or Superadmin or an ineligible User", async () => {
  for (const roleId of [1, 2]) {
    const admin = createAdminMock([
      ...canonicalSchemaResponses(),
      { data: { id: 3 }, error: null },
      { data: { id: 789, role_id: roleId, approval_status: "Approved" }, error: null },
    ]);
    assert.deepEqual(
      await updateManagedUser(admin, "Admin", "789", { role: "User" }, "actor-auth"),
      { status: "not_found" }
    );
    assert.equal(admin.calls.some((call) => call.rpc || call.update), false);
  }
  for (const changes of [{ is_blocked: true }, { status: "Inactive" }, { approval_status: "Rejected" }]) {
    const admin = createAdminMock([
      ...canonicalSchemaResponses(),
      { data: { id: 3 }, error: null },
      { data: {
        id: 789, role_id: 3, approval_status: "Approved", is_blocked: false, status: "Active",
        ...changes,
      }, error: null },
      { data: { name: "User" }, error: null },
    ]);
    assert.deepEqual(
      await updateManagedUser(admin, "Admin", "789", { role: "User" }, "actor-auth"),
      { status: "ineligible" }
    );
    assert.equal(admin.calls.some((call) => call.rpc || call.update), false);
  }
});

test("non-manager cannot submit a role change", async () => {
  const admin = createAdminMock([]);
  assert.deepEqual(
    await updateManagedUser(admin, "User", "789", { role: "User" }, "actor-auth"),
    { status: "forbidden" }
  );
  assert.equal(admin.calls.length, 0);
});

test("Superadmin cannot promote a pending, blocked or inactive account", async () => {
  for (const changes of [
    { approval_status: "Pending" }, { is_blocked: true }, { status: "Inactive" },
  ]) {
    const admin = createAdminMock([
      ...canonicalSchemaResponses(),
      { data: {
        id: 789, role_id: 3, auth_user_id: "auth-user",
        approval_status: "Approved", is_blocked: false, status: "Active",
        ...changes,
      }, error: null },
      { data: { name: "User" }, error: null },
    ]);
    assert.deepEqual(await updateManagedUser(admin, "Superadmin", "789", {
      role: "Superadmin",
    }, "actor-auth"), { status: "ineligible" });
    assert.equal(admin.calls.some((call) => call.rpc || call.update), false);
  }
});

test("text-role schema lists accounts using created_at without a role table", async () => {
  const admin = createAdminMock([
    { data: null, error: { code: "42703" } },
    { data: null, error: null },
    { data: null, error: { code: "42703" } },
    { data: null, error: null },
    {
      data: [
        {
          id: "11111111-1111-4111-8111-111111111111",
          first_name: "Ana",
          last_name: "User",
          email: "ana@example.com",
          role: "User",
          is_blocked: false,
          approval_status: "Approved",
          created_at: "2026-11-05T02:00:00.000Z",
        },
      ],
      count: 1,
      error: null,
    },
  ]);

  const result = await listManagedUsers(admin, "Superadmin", {
    search: "",
    role: "",
    status: "",
    page: 1,
    pageSize: 25,
  });

  assert.equal(result.status, "ok");
  assert.equal(result.users[0].role, "User");
  assert.equal(result.users[0].createdAt, "2026-11-05T02:00:00.000Z");
  assert.equal(admin.calls.some((call) => call.table === "role"), false);
  assert.deepEqual(admin.calls[4].filters[0], ["in", "role", ["User", "Admin", "Superadmin"]]);
});

test("Admin cannot update an Admin or Superadmin account", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    { data: { id: 2, role_id: 2, auth_user_id: "auth-admin" }, error: null },
    { data: { name: "Admin" }, error: null },
  ]);

  const result = await updateManagedUser(
    admin,
    "Admin",
    "2",
    { firstName: "Changed", lastName: "Name" }
  );

  assert.equal(result.status, "not_found");
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("Admin cannot update a Superadmin account", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    { data: { id: 1, role_id: 1, auth_user_id: "auth-superadmin" }, error: null },
    { data: { name: "Superadmin" }, error: null },
  ]);

  const result = await updateManagedUser(admin, "Admin", "1", {
    isBlocked: true,
  });

  assert.equal(result.status, "not_found");
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("Superadmin cannot block a Superadmin account", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    {
      data: {
        id: 1,
        role_id: 1,
        auth_user_id: "auth-superadmin",
        approval_status: "Approved",
        is_blocked: false,
        status: "Active",
      },
      error: null,
    },
    { data: { name: "Superadmin" }, error: null },
  ]);

  const result = await updateManagedUser(admin, "Superadmin", "1", {
    isBlocked: true,
  });

  assert.deepEqual(result, { status: "protected" });
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("Superadmin can edit another Superadmin's name without changing its role", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 1, role_id: 1, approval_status: "Approved", is_blocked: false, status: "Active" }, error: null },
    { data: { name: "Superadmin" }, error: null },
    { data: { id: 1 }, error: null },
  ]);
  assert.deepEqual(await updateManagedUser(admin, "Superadmin", "1", {
    firstName: "Edited", lastName: "Name",
  }), { status: "ok" });
  assert.deepEqual(admin.calls.find((call) => call.update).update, {
    first_name: "Edited", last_name: "Name",
  });
});

test("Superadmin role changes use the guarded transactional RPC", async () => {
  for (const [source, destination] of [
    ["User", "Superadmin"], ["Admin", "Superadmin"], ["Superadmin", "User"], ["Superadmin", "Admin"],
  ]) {
    const admin = createAdminMock([
      ...canonicalSchemaResponses(),
      { data: {
        id: 789, role_id: 2, auth_user_id: "target-auth",
        approval_status: "Approved", is_blocked: false, status: "Active",
      }, error: null },
      { data: { name: source }, error: null },
      { data: { id: 1 }, error: null },
      { data: true, error: null },
    ]);
    assert.deepEqual(await updateManagedUser(admin, "Superadmin", "789", {
      role: destination,
    }, "actor-auth"), { status: "ok" });
    assert.deepEqual(admin.calls.find((call) => call.rpc).args, {
      p_actor_id: "1", p_target_user_id: "789", p_expected_role: source, p_new_role: destination,
    });
    assert.equal(admin.calls.some((call) => call.update), false);
  }
});

test("last Superadmin protection is surfaced without direct updates", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: {
      id: 1, role_id: 1, auth_user_id: "auth-superadmin",
      approval_status: "Approved", is_blocked: false, status: "Active",
    }, error: null },
    { data: { name: "Superadmin" }, error: null },
    { data: { id: 1 }, error: null },
    { data: null, error: { code: "23001" } },
  ]);
  assert.deepEqual(await updateManagedUser(admin, "Superadmin", "1", {
    role: "User",
  }, "auth-superadmin"), { status: "protected" });
  assert.equal(admin.calls.some((call) => call.update), false);
});

test("Admin cannot assign the Superadmin role", async () => {
  const admin = createAdminMock([]);
  assert.deepEqual(await updateManagedUser(admin, "Admin", "789", {
    role: "Superadmin",
  }, "actor-auth"), { status: "forbidden" });
  assert.equal(admin.calls.length, 0);
});

test("approving a pending User accepts a UUID app_user ID", async () => {
  const id = "371ce88b-35f6-4bbc-a174-e6c29cfedd44";
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    { data: { was_blocked: false }, error: null },
  ]);

  const result = await decideWithApprovalSecret(admin, id, "approve");

  assert.equal(result.status, "ok");
  assert.equal(
    admin.calls.find(
      (call) => call.rpc === "approve_user_registration_with_notification"
    ).args.p_app_user_id,
    id
  );
  assert.deepEqual(await decideUserApproval(createAdminMock([]), "not-an-id", "approve"), {
    status: "invalid",
  });
});

test("Superadmin blocking a User with a BIGINT ID updates is_blocked after authorization", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 789, role_id: 3, auth_user_id: "auth-user" }, error: null },
    { data: { name: "User" }, error: null },
    { data: { id: 789 }, error: null },
  ]);

  const result = await updateManagedUser(admin, "Superadmin", "789", {
    isBlocked: true,
  });

  assert.equal(result.status, "ok");
  const updateCall = admin.calls.find((call) => call.update);
  assert.deepEqual(updateCall.update, { is_blocked: true });
  assert.deepEqual(updateCall.filters, [
    ["eq", "id", "789"],
    ["eq", "role_id", 3],
  ]);
});

test("unblocking a User with a BIGINT ID updates is_blocked after authorization", async () => {
  const admin = createAdminMock([
    ...canonicalSchemaResponses(),
    { data: { id: 3 }, error: null },
    {
      data: {
        id: 789,
        role_id: 3,
        auth_user_id: "auth-user",
        approval_status: "Approved",
        is_blocked: true,
        status: "Active",
      },
      error: null,
    },
    { data: { name: "User" }, error: null },
    { data: { id: 789 }, error: null },
  ]);

  const result = await updateManagedUser(admin, "Admin", "789", {
    isBlocked: false,
  });

  assert.equal(result.status, "ok");
  const updateCall = admin.calls.find((call) => call.update);
  assert.deepEqual(updateCall.update, { is_blocked: false });
  assert.deepEqual(updateCall.filters, [
    ["eq", "id", "789"],
    ["eq", "role_id", 3],
    ["neq", "approval_status", "Pending"],
  ]);
});
