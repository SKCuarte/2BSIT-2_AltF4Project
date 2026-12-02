import assert from "node:assert/strict";
import { test } from "node:test";
import { loadManagedUserRights } from "./rights-management.mjs";
import { getRightsWritePolicyDecision } from "./rights-management-policy.mjs";
import {
  getModuleSelectionState,
  getUserSelection,
  updateRightSelection,
} from "./rights-selection.mjs";
import {
  planRightsChanges,
  saveManagedUserRights,
  validateRightsSelection,
} from "./rights-management-write.mjs";

const userId = "00000000-0000-0000-0000-000000000001";

function mockAdmin(responses) {
  const calls = [];
  return {
    calls,
    from(table) {
      const call = { table, filters: [] };
      calls.push(call);
      const query = {
        select() { return query; },
        limit() { return query; },
        eq(column, value) { call.filters.push([column, value]); return query; },
        in(column, value) { call.filters.push([column, value]); return query; },
        order() { return query; },
        range(start, end) { call.range = [start, end]; return query; },
        maybeSingle() { return Promise.resolve(responses.shift()); },
        then(resolve, reject) { return Promise.resolve(responses.shift()).then(resolve, reject); },
      };
      return query;
    },
  };
}

function targetResponses(role = "User") {
  return [
    { error: null }, { error: null }, { error: null },
    {
      data: {
        id: userId,
        role_id: role === "Superadmin" ? 1 : role === "Admin" ? 2 : 3,
        status: "Active",
        approval_status: "Approved",
        is_blocked: false,
      },
      error: null,
    },
    { data: { name: role }, error: null },
  ];
}

function eligibleActor(roleName) {
  return {
    roleName,
    actorStatus: "Active",
    actorApprovalStatus: "Approved",
    actorIsBlocked: false,
  };
}

function catalogue() {
  const codes = ["CUSTOMER", "PRODUCT", "HR", "SALES", "REPORTS"];
  const counts = [3, 6, 13, 7, 7];
  const modules = codes.map((code, index) => ({ id: index + 1, code, name: code }));
  let id = 0;
  const rights = modules.flatMap((module, index) =>
    Array.from({ length: counts[index] }, () => {
      id += 1;
      return { id, module_id: module.id, code: `RIGHT_${id}`, label: `Right ${id}` };
    })
  );
  return { modules, rights };
}

test("loads grouped rights and only active assignments for the selected user", async () => {
  const { modules, rights } = catalogue();
  const admin = mockAdmin([
    ...targetResponses(),
    { data: modules, error: null },
    { data: rights, error: null },
    { data: [{ right_id: 1 }, { right_id: 1 }, { right_id: 4 }], count: 3, error: null },
  ]);
  const result = await loadManagedUserRights(admin, eligibleActor("Admin"), userId);
  assert.equal(result.status, "ok");
  assert.deepEqual(result.modules.map((module) => module.rights.length), [3, 6, 13, 7, 7]);
  assert.deepEqual(result.modules.flatMap((module) => module.rights.filter((right) => right.assigned).map((right) => right.id)), ["1", "4"]);
  const permissions = admin.calls.find((call) => call.table === "user_permission");
  assert.ok(permissions.filters.some(([column, value]) => column === "user_id" && value === userId));
  assert.ok(permissions.filters.some(([column, value]) => column === "status" && value === "Active"));
});

test("eligible Superadmins can load rights for eligible Superadmin targets", async () => {
  const { modules, rights } = catalogue();
  const admin = mockAdmin([
    ...targetResponses("Superadmin"),
    { data: modules, error: null },
    { data: rights, error: null },
    { data: [], count: 0, error: null },
  ]);
  const result = await loadManagedUserRights(
    admin,
    eligibleActor("Superadmin"),
    userId
  );
  assert.equal(result.status, "ok");
  assert.equal(admin.calls.some((call) => call.table === "module"), true);
});

test("rejects targets outside the actor's rights-management matrix", async () => {
  for (const [actor, role] of [
    ["Admin", "Admin"],
    ["Admin", "Superadmin"],
    ["User", "User"],
  ]) {
    const admin = mockAdmin(targetResponses(role));
    assert.equal(
      (await loadManagedUserRights(admin, eligibleActor(actor), userId)).status,
      "forbidden"
    );
    assert.equal(admin.calls.some((call) => call.table === "module"), false);
  }
  const admin = mockAdmin([]);
  assert.equal(
    (await loadManagedUserRights(admin, eligibleActor("Admin"), "invalid")).status,
    "invalid"
  );
  assert.equal(admin.calls.length, 0);
});

test("reads assignments beyond the first page when duplicate rows exist", async () => {
  const { modules, rights } = catalogue();
  const admin = mockAdmin([
    ...targetResponses(),
    { data: modules, error: null },
    { data: rights, error: null },
    { data: Array.from({ length: 1000 }, () => ({ right_id: 1 })), count: 1001, error: null },
    { data: [{ right_id: 36 }], count: 1001, error: null },
  ]);
  const result = await loadManagedUserRights(admin, eligibleActor("Superadmin"), userId);
  assert.equal(result.status, "ok");
  assert.deepEqual(result.modules.flatMap((module) => module.rights.filter((right) => right.assigned).map((right) => right.id)), ["1", "36"]);
});

test("continues pagination when the API caps pages below the requested size", async () => {
  const { modules, rights } = catalogue();
  const admin = mockAdmin([
    ...targetResponses(),
    { data: modules, error: null },
    { data: rights, error: null },
    { data: [{ right_id: 1 }, { right_id: 4 }], count: 3, error: null },
    { data: [{ right_id: 36 }], count: 3, error: null },
  ]);
  const result = await loadManagedUserRights(admin, eligibleActor("Admin"), userId);
  assert.equal(result.status, "ok");
  assert.deepEqual(result.modules.flatMap((module) => module.rights.filter((right) => right.assigned).map((right) => right.id)), ["1", "4", "36"]);
  assert.deepEqual(admin.calls.filter((call) => call.table === "user_permission").map((call) => call.range), [[0, 999], [2, 1001]]);
});

test("fails closed when the assignment count cannot be fully read", async () => {
  const { modules, rights } = catalogue();
  const admin = mockAdmin([
    ...targetResponses(),
    { data: modules, error: null },
    { data: rights, error: null },
    { data: [], count: 1, error: null },
  ]);
  assert.equal((await loadManagedUserRights(admin, eligibleActor("Admin"), userId)).code, "incomplete_permission_query");
});

test("fails closed for missing catalogue items and permission query errors", async () => {
  const { modules, rights } = catalogue();
  const invalid = mockAdmin([
    ...targetResponses(), { data: modules, error: null },
    { data: rights.slice(1), error: null },
  ]);
  assert.equal((await loadManagedUserRights(invalid, eligibleActor("Admin"), userId)).code, "invalid_rights_catalogue");
  const failed = mockAdmin([
    ...targetResponses(), { data: modules, error: null },
    { data: rights, error: null }, { data: null, error: { code: "failure" } },
  ]);
  assert.equal((await loadManagedUserRights(failed, eligibleActor("Admin"), userId)).code, "failure");
});

test("validates a unique, bounded selection of bigint right IDs", () => {
  assert.deepEqual(validateRightsSelection({ rightIds: ["1", "9223372036854775807"] }), {
    status: "ok",
    rightIds: ["1", "9223372036854775807"],
  });
  for (const value of [
    { rightIds: ["1", "1"] },
    { rightIds: ["0"] },
    { rightIds: ["9223372036854775808"] },
    { rightIds: Array.from({ length: 37 }, (_, index) => String(index + 1)) },
    { rightIds: [1.5] },
    { rightIds: ["1"], actorId: userId },
    {},
  ]) {
    assert.deepEqual(validateRightsSelection(value), { status: "invalid" });
  }
});

test("plans grants and soft revokes without deleting assignment history", () => {
  assert.deepEqual(
    planRightsChanges(
      ["1", "2", "3"],
      [
        { right_id: "1", status: "Active" },
        { right_id: "2", status: "Active" },
        { right_id: "3", status: "Inactive" },
      ],
      ["1", "3"]
    ),
    { status: "ok", grantRightIds: ["3"], revokeRightIds: ["2"] }
  );
});

test("module and global draft controls update local selection without touching assignments", () => {
  const assigned = new Set(["1", "3"]);
  const moduleAll = updateRightSelection(assigned, ["1", "2"], true);
  assert.deepEqual([...moduleAll].sort(), ["1", "2", "3"]);
  const moduleNone = updateRightSelection(moduleAll, ["1", "2"], false);
  assert.deepEqual([...moduleNone], ["3"]);
  const allRights = updateRightSelection(moduleNone, ["1", "2", "3", "4"], true);
  assert.deepEqual([...allRights].sort(), ["1", "2", "3", "4"]);
  assert.deepEqual([...assigned].sort(), ["1", "3"]);
});

test("selection state is scoped to the current user", () => {
  const priorUserSelection = { userId: "user-a", ids: new Set(["1", "2"]) };
  const currentUserAssigned = new Set(["3"]);
  const selected = getUserSelection(priorUserSelection, "user-b", currentUserAssigned);

  assert.deepEqual([...selected], ["3"]);
  assert.deepEqual([...priorUserSelection.ids].sort(), ["1", "2"]);
});

test("module checkbox state handles empty, partial, and fully selected modules", () => {
  const selected = new Set(["1", "3"]);
  assert.deepEqual(getModuleSelectionState([], selected), {
    checked: false,
    indeterminate: false,
  });
  assert.deepEqual(getModuleSelectionState(["1", "2"], selected), {
    checked: false,
    indeterminate: true,
  });
  assert.deepEqual(getModuleSelectionState(["1", "3"], selected), {
    checked: true,
    indeterminate: false,
  });
});

test("fails closed on duplicate active assignments and selections outside the catalogue", () => {
  assert.deepEqual(
    planRightsChanges(
      ["1"],
      [{ right_id: "1", status: "Active" }, { right_id: "1", status: "Active" }],
      ["1"]
    ),
    { status: "duplicate_active" }
  );
  assert.deepEqual(planRightsChanges(["1"], [], ["2"]), { status: "invalid" });
});

test("the complete eligible grant/revoke matrix is enforced", () => {
  const eligible = {
    actorStatus: "Active",
    actorApprovalStatus: "Approved",
    actorIsBlocked: false,
    targetStatus: "Active",
    targetApprovalStatus: "Approved",
    targetIsBlocked: false,
  };
  for (const [actorRole, targetRole] of [
    ["Superadmin", "Superadmin"],
    ["Superadmin", "Admin"],
    ["Superadmin", "User"],
    ["Admin", "User"],
  ]) {
    assert.deepEqual(
      getRightsWritePolicyDecision({ ...eligible, actorRole, targetRole }),
      { allowed: true, code: "allowed" }
    );
  }
  for (const [actorRole, targetRole] of [
    ["Admin", "Admin"],
    ["Admin", "Superadmin"],
    ["User", "Superadmin"],
    ["User", "Admin"],
    ["User", "User"],
  ]) {
    assert.equal(
      getRightsWritePolicyDecision({ ...eligible, actorRole, targetRole }).allowed,
      false
    );
  }
  for (const actor of [
    { actorStatus: "Inactive" },
    { actorApprovalStatus: "Pending" },
    { actorApprovalStatus: "Rejected" },
    { actorIsBlocked: true },
    { actorStatus: undefined },
  ]) {
    assert.deepEqual(
      getRightsWritePolicyDecision({
        ...eligible, ...actor, actorRole: "Superadmin", targetRole: "User",
      }),
      { allowed: false, code: "ineligible_actor" }
    );
  }
  for (const target of [
    { targetStatus: "Inactive" },
    { targetApprovalStatus: "Pending" },
    { targetApprovalStatus: "Rejected" },
    { targetIsBlocked: true },
    { targetStatus: undefined },
  ]) {
    assert.deepEqual(
      getRightsWritePolicyDecision({
        ...eligible, ...target, actorRole: "Superadmin", targetRole: "User",
      }),
      { allowed: false, code: "ineligible_target" }
    );
  }
});

test("eligible actors can save rights only for matrix-authorized target roles", async () => {
  const calls = [];
  const admin = {
    async rpc(name, parameters) {
      calls.push({ name, parameters });
      return { data: 2, error: null };
    },
  };

  for (const [actorRole, targetRole] of [
    ["Superadmin", "Superadmin"],
    ["Superadmin", "Admin"],
    ["Superadmin", "User"],
    ["Admin", "User"],
  ]) {
    assert.deepEqual(
      await saveManagedUserRights(admin, "actor-id", userId, ["1", "3"], {
        actorRole,
        actorStatus: "Active",
        actorApprovalStatus: "Approved",
        actorIsBlocked: false,
        targetRole,
        targetStatus: "Active",
        targetApprovalStatus: "Approved",
        targetIsBlocked: false,
      }),
      { status: "ok", changedCount: 2 }
    );
  }

  for (const context of [
    {
      actorRole: "Admin", targetRole: "Admin", targetStatus: "Active",
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Approved", targetIsBlocked: false,
    },
    {
      actorRole: "Admin", targetRole: "Superadmin", targetStatus: "Active",
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Approved", targetIsBlocked: false,
    },
    {
      actorRole: "User", targetRole: "User", targetStatus: "Active",
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Approved", targetIsBlocked: false,
    },
    {
      actorRole: "Superadmin", targetRole: "User", targetStatus: "Active",
      actorStatus: "Pending", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Approved", targetIsBlocked: false,
    },
    {
      actorRole: "Superadmin", targetRole: "User", targetStatus: "Active",
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Pending", targetIsBlocked: false,
    },
    {
      actorRole: "Superadmin", targetRole: "User", targetStatus: "Active",
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Rejected", targetIsBlocked: false,
    },
    {
      actorRole: "Superadmin", targetRole: "User", targetStatus: "Inactive",
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Approved", targetIsBlocked: false,
    },
    {
      actorRole: "Superadmin", targetRole: "User", targetStatus: "Active",
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Approved", targetIsBlocked: true,
    },
    {
      actorRole: "Superadmin", targetRole: "User", targetStatus: undefined,
      actorStatus: "Active", actorApprovalStatus: "Approved", actorIsBlocked: false,
      targetApprovalStatus: "Approved", targetIsBlocked: false,
    },
  ]) {
    assert.equal(
      (await saveManagedUserRights(admin, "actor-id", userId, ["1"], context)).status,
      "forbidden"
    );
  }
  assert.equal(calls.length, 4, "Denied policy decisions must not call the RPC");
});

test("RPC authorization errors fail closed as forbidden", async () => {
  const admin = {
    async rpc() {
      return { data: null, error: { code: "42501" } };
    },
  };
  assert.deepEqual(
    await saveManagedUserRights(admin, "actor-id", userId, ["1"], {
      actorRole: "Superadmin",
      actorStatus: "Active",
      actorApprovalStatus: "Approved",
      actorIsBlocked: false,
      targetRole: "User",
      targetStatus: "Active",
      targetApprovalStatus: "Approved",
      targetIsBlocked: false,
    }),
    { status: "forbidden", code: "42501" }
  );
});
