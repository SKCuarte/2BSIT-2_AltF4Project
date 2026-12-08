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

function mockAdmin(
  responses,
  moduleAccessResponse = { data: [], count: 0, error: null }
) {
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
        neq(column, value) { call.filters.push([column, value]); return query; },
        in(column, value) { call.filters.push([column, value]); return query; },
        order() { return query; },
        range(start, end) { call.range = [start, end]; return query; },
        maybeSingle() { return Promise.resolve(responses.shift()); },
        then(resolve, reject) {
          const response = table === "user_module_access"
            ? moduleAccessResponse
            : responses.shift();
          if (["module", "rights"].includes(table) && Array.isArray(response?.data) &&
              !Object.hasOwn(response, "count")) {
            response.count = response.data.length;
          }
          return Promise.resolve(response).then(resolve, reject);
        },
      };
      return query;
    },
  };
}

function targetResponses(role = "User", actor = "Superadmin") {
  return [
    { error: null }, { error: null }, { error: null },
    ...(actor === "Admin" ? [{ data: { id: 3 }, error: null }] : []),
    { data: { id: userId, role_id: role === "User" ? 3 : role === "Admin" ? 2 : 1, approval_status: "Approved", is_blocked: false, status: "Active" }, error: null },
    { data: { name: role }, error: null },
  ];
}

function catalogue() {
  const codes = ["CUSTOMER", "PRODUCT", "HR", "SALES", "REPORTS", "DEPARTMENT"];
  const counts = [3, 6, 10, 7, 7, 3];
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
  const result = await loadManagedUserRights(admin, "Superadmin", userId);
  assert.equal(result.status, "ok");
  assert.deepEqual(result.modules.map((module) => module.rights.length), [3, 6, 10, 7, 7, 3]);
  assert.deepEqual(result.modules.flatMap((module) => module.rights.filter((right) => right.assigned).map((right) => right.id)), ["1", "4"]);
  const permissions = admin.calls.find((call) => call.table === "user_permission");
  assert.ok(permissions.filters.some(([column, value]) => column === "user_id" && value === userId));
  assert.ok(permissions.filters.some(([column, value]) => column === "status" && value === "Active"));
});

test("loads module visibility grants separately from action rights", async () => {
  const { modules, rights } = catalogue();
  const admin = mockAdmin([
    ...targetResponses(),
    { data: modules, error: null },
    { data: rights, error: null },
    { data: [{ right_id: 1 }], count: 1, error: null },
  ], { data: [{ module_id: 2 }], count: 1, error: null });
  const result = await loadManagedUserRights(admin, "Superadmin", userId);

  assert.equal(result.status, "ok");
  assert.deepEqual(
    result.modules.map((module) => module.moduleAccessAssigned),
    [false, true, false, false, false, false]
  );
  assert.deepEqual(
    result.modules.flatMap((module) =>
      module.rights.filter((right) => right.assigned).map((right) => right.code)
    ),
    ["RIGHT_1"]
  );
  assert.ok(admin.calls.some((call) => call.table === "user_module_access"));
});

test("rejects unmanageable targets before querying the catalogue", async () => {
  for (const [actor, role, status] of [["Admin", "Admin", "not_found"], ["Admin", "Superadmin", "not_found"], ["User", "User", "forbidden"]]) {
    const admin = mockAdmin(targetResponses(role, actor));
    assert.equal((await loadManagedUserRights(admin, actor, userId)).status, status);
    assert.equal(admin.calls.some((call) => call.table === "module"), false);
  }
  const admin = mockAdmin([]);
  assert.equal((await loadManagedUserRights(admin, "Admin", "invalid")).status, "invalid");
  assert.equal(admin.calls.length, 0);
});

test("Superadmin can view another eligible Superadmin's implicit rights without assignments", async () => {
  const { modules, rights } = catalogue();
  const admin = mockAdmin([
    ...targetResponses("Superadmin"), { data: modules, error: null },
    { data: rights, error: null },
  ]);
  const result = await loadManagedUserRights(admin, "Superadmin", userId);
  assert.equal(result.status, "ok");
  assert.equal(result.modules.flatMap((module) => module.rights).length, 36);
  assert.ok(result.modules.flatMap((module) => module.rights).every((right) => right.assigned));
  assert.ok(result.modules.every((module) => module.moduleAccessAssigned));
  assert.equal(admin.calls.some((call) => call.table === "user_permission"), false);
  assert.equal(admin.calls.some((call) => call.table === "user_module_access"), false);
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
  const result = await loadManagedUserRights(admin, "Superadmin", userId);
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
  const result = await loadManagedUserRights(admin, "Superadmin", userId);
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
  assert.equal((await loadManagedUserRights(admin, "Superadmin", userId)).code, "incomplete_permission_query");
});

test("handles inactive rights and modules without exposing their assignments", async () => {
  const { modules, rights } = catalogue();
  const activeModules = modules.filter((module) => module.code !== "PRODUCT");
  const activeRights = rights.filter((right) => right.id !== 1);
  const admin = mockAdmin([
    ...targetResponses(), { data: activeModules, error: null },
    { data: activeRights, error: null }, { data: [{ right_id: 2 }], count: 1, error: null },
  ]);
  const result = await loadManagedUserRights(admin, "Superadmin", userId);
  assert.equal(result.status, "ok");
  assert.deepEqual(result.modules.map((module) => module.code), ["CUSTOMER", "HR", "SALES", "REPORTS", "DEPARTMENT"]);
  assert.deepEqual(result.modules[0].rights.map((right) => [right.id, right.assigned]), [["2", true], ["3", false]]);
  const selectedIds = admin.calls.find((call) => call.table === "user_permission")
    .filters.find(([column]) => column === "right_id")[1];
  assert.equal(selectedIds.includes(1), false);
  assert.equal(selectedIds.includes(4), false);
});

test("an empty active catalogue does not query permissions", async () => {
  const admin = mockAdmin([
    ...targetResponses(), { data: [], error: null }, { data: [], error: null },
  ]);
  assert.deepEqual(await loadManagedUserRights(admin, "Superadmin", userId), { status: "ok", modules: [] });
  assert.equal(admin.calls.some((call) => call.table === "user_permission"), false);
});

test("fails closed for incomplete catalogue results and permission query errors", async () => {
  const { modules, rights } = catalogue();
  const invalid = mockAdmin([
    ...targetResponses(), { data: modules, error: null },
    { data: rights.slice(1), count: rights.length, error: null },
  ]);
  assert.equal((await loadManagedUserRights(invalid, "Superadmin", userId)).code, "invalid_rights_catalogue");
  const failed = mockAdmin([
    ...targetResponses(), { data: modules, error: null },
    { data: rights, error: null }, { data: null, error: { code: "failure" } },
  ]);
  assert.equal((await loadManagedUserRights(failed, "Superadmin", userId)).code, "failure");
});

test("validates a unique, bounded selection of bigint right IDs", () => {
  assert.deepEqual(validateRightsSelection({
    rightIds: ["1", "9223372036854775807"],
    moduleIds: ["2"],
  }), {
    status: "ok",
    rightIds: ["1", "9223372036854775807"],
    moduleIds: ["2"],
  });
  for (const value of [
    { rightIds: ["1", "1"], moduleIds: [] },
    { rightIds: ["0"], moduleIds: [] },
    { rightIds: ["9223372036854775808"], moduleIds: [] },
    { rightIds: Array.from({ length: 37 }, (_, index) => String(index + 1)), moduleIds: [] },
    { rightIds: [1.5], moduleIds: [] },
    { rightIds: ["1"], moduleIds: ["2", "2"] },
    { rightIds: ["1"], moduleIds: ["0"] },
    { rightIds: ["1"], moduleIds: Array.from({ length: 101 }, (_, index) => String(index + 1)) },
    { rightIds: ["1"], actorId: userId, moduleIds: [] },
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

test("rights matrix permits Superadmins to manage Admin and User targets", async () => {
  for (const actor of ["Superadmin", "Admin", "User"]) {
    for (const role of ["Superadmin", "Admin", "User"]) {
      const allowed = (actor === "Superadmin" && ["User", "Admin"].includes(role)) ||
        (actor === "Admin" && role === "User");
      assert.equal(getRightsWritePolicyDecision({ actorRole: actor, targetRole: role }).allowed, allowed);
      const admin = mockAdmin(targetResponses(role, actor));
      const calls = [];
      admin.rpc = async (name, args) => {
        calls.push({ name, args });
        return { data: 2, error: null };
      };
      const result = await saveManagedUserRights(admin, actor, "2", userId, ["1", "3"]);
      assert.equal(result.status, allowed ? "ok" : actor === "Admin" ? "not_found" : "forbidden", `${actor} -> ${role}`);
      assert.equal(calls.length, allowed ? 1 : 0);
      if (allowed) {
        assert.equal(calls[0].name, "manage_user_access_managed_roles");
        assert.deepEqual(calls[0].args.p_module_ids, []);
      }
    }
  }
});

test("rights writes send module grants in the same guarded RPC", async () => {
  const admin = mockAdmin(targetResponses());
  const calls = [];
  admin.rpc = async (name, args) => {
    calls.push({ name, args });
    return { data: 3, error: null };
  };

  assert.deepEqual(
    await saveManagedUserRights(admin, "Superadmin", "2", userId, ["1"], ["2", "6"]),
    { status: "ok", changedCount: 3 }
  );
  assert.deepEqual(calls, [{
    name: "manage_user_access_managed_roles",
    args: {
      p_actor_id: "2",
      p_target_user_id: userId,
      p_right_ids: ["1"],
      p_module_ids: ["2", "6"],
    },
  }]);
});
test("rights writes reject blocked, pending, and inactive targets", async () => {
  for (const changes of [{ is_blocked: true }, { approval_status: "Pending" }, { status: "Inactive" }]) {
    const responses = targetResponses();
    Object.assign(responses[3].data, changes);
    const admin = mockAdmin(responses);
    admin.rpc = () => { throw new Error("RPC must not be called"); };
    assert.equal((await saveManagedUserRights(admin, "Superadmin", "2", userId, ["1"])).status, "forbidden");
  }
});

test("rights writes fail closed if the guarded database function is not deployed", async () => {
  const admin = mockAdmin(targetResponses());
  admin.rpc = async () => ({ data: null, error: { code: "PGRST202" } });
  assert.deepEqual(await saveManagedUserRights(admin, "Superadmin", "2", userId, ["1"]), {
    status: "unavailable", code: "PGRST202",
  });
});
