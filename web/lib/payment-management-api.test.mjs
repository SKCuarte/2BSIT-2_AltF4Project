import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

function loadTypeScript(filePath, imports) {
  const javascript = ts.transpileModule(readFileSync(filePath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filePath,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", javascript)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

const validation = loadTypeScript(
  fileURLToPath(new URL("./payment-validation.ts", import.meta.url)),
  {}
);
const management = loadTypeScript(
  fileURLToPath(new URL("./payment-management-api.ts", import.meta.url)),
  {
    "next/server": {
      NextResponse: { json: (body, init) => Response.json(body, init) },
    },
  }
);
let authorization;
const routes = loadTypeScript(
  fileURLToPath(new URL("../app/api/sales/[transno]/payments/[paymentId]/route.ts", import.meta.url)),
  {
    "next/server": {
      NextResponse: { json: (body, init) => Response.json(body, init) },
    },
    "@/lib/require-right": {
      requireRight: async () => authorization,
    },
    "@/lib/payment-management-api": management,
    "@/lib/payment-validation": validation,
  }
);

function authorize(role = "Admin", status = "ok", rpcResult = { data: true, error: null }) {
  const rpcCalls = [];
  authorization = status === "ok"
    ? {
        status,
        role,
        authUserId: "00000000-0000-4000-8000-000000000021",
        admin: {
          async rpc(name, args) {
            rpcCalls.push({ name, args });
            return rpcResult;
          },
        },
      }
    : { status };
  return rpcCalls;
}

function context(transno = "TR000001", paymentId = "OR000166") {
  return { params: Promise.resolve({ transno, paymentId }) };
}

function updateRequest(body = {
  payment_date: "2026-03-04",
  payment_amount: "12.50",
}) {
  return new Request(
    "http://localhost/api/sales/TR000001/payments/OR000166",
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
}

test("Admin and Superadmin edit, delete, and restore payments through the guarded RPC", async () => {
  for (const role of ["Admin", "Superadmin"]) {
    for (const [method, request, action] of [
      ["PUT", updateRequest(), "EDIT"],
      ["DELETE", new Request("http://localhost", { method: "DELETE" }), "DELETE"],
      ["PATCH", new Request("http://localhost", { method: "PATCH" }), "RESTORE"],
    ]) {
      const rpcCalls = authorize(role);
      const response = await routes[method](request, context());
      assert.equal(response.status, 200);
      assert.deepEqual(rpcCalls, [{
        name: "manage_payment",
        args: {
          p_action: action,
          p_transno: "TR000001",
          p_orno: "OR000166",
          p_paydate: action === "EDIT" ? "2026-03-04" : null,
          p_amount: action === "EDIT" ? "12.50" : null,
          p_actor_auth_user_id: "00000000-0000-4000-8000-000000000021",
        },
      }]);
    }
  }
});

test("ordinary Users cannot manage payments even when Sales access is present", async () => {
  for (const [method, request] of [
    ["PUT", updateRequest()],
    ["DELETE", new Request("http://localhost", { method: "DELETE" })],
    ["PATCH", new Request("http://localhost", { method: "PATCH" })],
  ]) {
    const rpcCalls = authorize("User");
    const response = await routes[method](request, context());
    assert.equal(response.status, 403);
    assert.equal(rpcCalls.length, 0);
  }
});

test("invalid payment updates and client-supplied identity or stamp fields are rejected", async () => {
  const rpcCalls = authorize();
  for (const body of [
    { payment_date: "2026-02-30", payment_amount: "12.50" },
    { payment_date: "2026-03-04", payment_amount: "0" },
    {
      payment_date: "2026-03-04",
      payment_amount: "12.50",
      stamp: "client value",
    },
    {
      payment_date: "2026-03-04",
      payment_amount: "12.50",
      payment_id: "OR000001",
    },
  ]) {
    const response = await routes.PUT(updateRequest(body), context());
    assert.equal(response.status, 400);
  }
  assert.equal(rpcCalls.length, 0);
});

test("missing management RPC reports the required migration", async () => {
  authorize("Admin", "ok", {
    data: null,
    error: { code: "PGRST202" },
  });
  const response = await routes.DELETE(
    new Request("http://localhost", { method: "DELETE" }),
    context()
  );
  const body = await response.json();
  assert.equal(response.status, 503);
  assert.match(body.error, /migration 055_payment_management\.sql/);
  assert.match(body.error, /schema cache/);
});

test("payment route rejects invalid transaction and payment identifiers", async () => {
  const rpcCalls = authorize();
  assert.equal(
    (await routes.PATCH(
      new Request("http://localhost", { method: "PATCH" }),
      context("invalid")
    )).status,
    400
  );
  assert.equal(
    (await routes.PATCH(
      new Request("http://localhost", { method: "PATCH" }),
      context("TR000001", "invalid")
    )).status,
    400
  );
  assert.equal(rpcCalls.length, 0);
});
