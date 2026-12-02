import assert from "node:assert/strict";
import { test } from "node:test";
import { createRightsManagementPostHandler } from "./rights-management-post.mjs";

function createRequest(rightIds) {
  return new Request("http://localhost/api/admin/users/7/rights", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ rightIds }),
  });
}

function createHandler({
  roleName,
  targetRole = "User",
  actorStatus = "Active",
  actorApprovalStatus = "Approved",
  actorIsBlocked = false,
  targetStatus = "Active",
  targetApprovalStatus = "Approved",
  targetIsBlocked = false,
}) {
  const calls = [];
  const admin = {
    async rpc(name, parameters) {
      calls.push({ name, parameters });
      return { data: 1, error: null };
    },
  };
  const handler = createRightsManagementPostHandler({
    async getContext() {
      return {
        status: "ok",
        admin,
        roleName,
        authUserId: "auth-actor",
        actorStatus,
        actorApprovalStatus,
        actorIsBlocked,
      };
    },
    async getTarget(_admin, _role, id) {
      assert.equal(id, "7");
      return {
        status: "ok",
        role: targetRole,
        schema: { statusColumn: "status" },
        account: {
          status: targetStatus,
          approval_status: targetApprovalStatus,
          is_blocked: targetIsBlocked,
        },
      };
    },
    async getActor(_admin, authUserId) {
      assert.equal(authUserId, "auth-actor");
      return { data: { id: "12" }, error: null };
    },
  });
  return { handler, calls };
}

test("direct rights POST allows an eligible Admin to manage an eligible User", async () => {
  const { handler, calls } = createHandler({ roleName: "Admin" });

  const response = await handler(createRequest(["3"]), {
    params: Promise.resolve({ id: "7" }),
  });

  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true, changedCount: 1 });
  const revokeResponse = await handler(createRequest([]), {
    params: Promise.resolve({ id: "7" }),
  });
  assert.equal(revokeResponse.status, 200);
  assert.deepEqual(await revokeResponse.json(), { ok: true, changedCount: 1 });
  assert.deepEqual(calls, [
    {
      name: "manage_user_permissions",
      parameters: { p_actor_id: "12", p_target_user_id: "7", p_right_ids: ["3"] },
    },
    {
      name: "manage_user_permissions",
      parameters: { p_actor_id: "12", p_target_user_id: "7", p_right_ids: [] },
    },
  ]);
});

test("direct rights POST allows an eligible Superadmin to manage another Superadmin", async () => {
  const { handler, calls } = createHandler({
    roleName: "Superadmin",
    targetRole: "Superadmin",
  });

  const grantResponse = await handler(createRequest(["3"]), {
    params: Promise.resolve({ id: "7" }),
  });
  assert.equal(grantResponse.status, 200);
  assert.deepEqual(await grantResponse.json(), { ok: true, changedCount: 1 });

  const revokeResponse = await handler(createRequest([]), {
    params: Promise.resolve({ id: "7" }),
  });
  assert.equal(revokeResponse.status, 200);
  assert.deepEqual(await revokeResponse.json(), { ok: true, changedCount: 1 });
  assert.deepEqual(calls, [
    {
      name: "manage_user_permissions",
      parameters: { p_actor_id: "12", p_target_user_id: "7", p_right_ids: ["3"] },
    },
    {
      name: "manage_user_permissions",
      parameters: { p_actor_id: "12", p_target_user_id: "7", p_right_ids: [] },
    },
  ]);
});

test("direct rights POST denies Admin target escalation and ineligible accounts", async () => {
  for (const options of [
    { roleName: "Admin", targetRole: "Admin" },
    { roleName: "Admin", targetRole: "Superadmin" },
    { roleName: "User", targetRole: "User" },
    { roleName: "Superadmin", targetRole: "User", actorStatus: "Inactive" },
    { roleName: "Superadmin", targetRole: "User", actorApprovalStatus: "Pending" },
    { roleName: "Superadmin", targetRole: "User", actorIsBlocked: true },
    { roleName: "Superadmin", targetRole: "User", targetStatus: "Inactive" },
    { roleName: "Superadmin", targetRole: "User", targetApprovalStatus: "Rejected" },
    { roleName: "Superadmin", targetRole: "User", targetIsBlocked: true },
  ]) {
    const { handler, calls } = createHandler(options);
    const response = await handler(createRequest(["3"]), {
      params: Promise.resolve({ id: "7" }),
    });
    assert.equal(response.status, 403);
    assert.deepEqual(calls, []);
  }
});
