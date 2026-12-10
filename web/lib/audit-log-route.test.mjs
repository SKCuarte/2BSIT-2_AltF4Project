import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";

const require = createRequire(import.meta.url);

function loadRoute({ authorization, account = { id: 17 }, result } = {}) {
  const calls = { from: [], rpc: [] };
  const admin = {
    from(table) {
      const query = {
        select(columns) {
          calls.from.push({ table, columns });
          return query;
        },
        eq(column, value) {
          calls.from[calls.from.length - 1].filter = [column, value];
          return query;
        },
        maybeSingle: async () => ({ data: account, error: null }),
      };
      return query;
    },
    async rpc(name, args) {
      calls.rpc.push({ name, args });
      return result ?? {
        data: [{
          audit_identifier: "5",
          occurred_at: "2026-12-10T02:00:00.000Z",
          table_name: "app_user",
          action: "EDIT",
          actor: "superadmin@example.invalid",
          record_key: "17",
          old_values: { password_hash: "must-not-leak" },
          new_values: { access_token: "must-not-leak" },
        }],
        error: null,
      };
    },
  };
  const sourcePath = fileURLToPath(
    new URL("../app/api/admin/audit-log/route.ts", import.meta.url)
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
      if (name === "next/server") {
        return {
          NextResponse: {
            json: (body, options = {}) => ({
              body,
              status: options.status ?? 200,
              headers: options.headers ?? {},
            }),
          },
        };
      }
      if (name === "@/lib/superadmin-route") {
        return {
          requireSuperadmin: async () =>
            authorization ?? {
              ok: true,
              admin,
              user: { id: "auth-superadmin-id" },
              role: "Superadmin",
            },
        };
      }
      if (name === "@/lib/audit-log.mjs") {
        return require("../lib/audit-log.mjs");
      }
      return require(name);
    },
    loaded,
    loaded.exports
  );

  return { GET: loaded.exports.GET, calls };
}

test("denies requests before touching audit records when Superadmin access fails", async () => {
  const route = loadRoute({
    authorization: {
      ok: false,
      status: 403,
    },
  });
  const response = await route.GET(new Request("https://example.invalid/api/admin/audit-log"));

  assert.equal(response.status, 403);
  assert.equal(route.calls.from.length, 0);
  assert.equal(route.calls.rpc.length, 0);
});

test("uses the verified parameterized query and returns only safe fields", async () => {
  const route = loadRoute();
  const response = await route.GET(new Request(
    "https://example.invalid/api/admin/audit-log?startDate=2026-12-01&endDate=2026-12-10&actor=admin%40example.invalid&table=app_user&action=EDIT&page=1"
  ));

  assert.equal(response.status, 200);
  assert.deepEqual(route.calls.from, [{
    table: "app_user",
    columns: "id",
    filter: ["auth_user_id", "auth-superadmin-id"],
  }]);
  assert.deepEqual(route.calls.rpc, [{
    name: "audit_log_query",
    args: {
      p_actor_user_id: "17",
      p_start_date: "2026-12-01",
      p_end_date: "2026-12-10",
      p_table_name: "app_user",
      p_action: "EDIT",
      p_actor: "admin@example.invalid",
    },
  }]);
  assert.deepEqual(Object.keys(response.body.entries[0]), [
    "audit_identifier",
    "occurred_at",
    "table_name",
    "action",
    "actor",
    "record_key",
  ]);
  assert.equal(response.headers["Cache-Control"], "private, no-store");
});

test("rejects invalid filters before querying the database", async () => {
  const route = loadRoute();
  const response = await route.GET(new Request(
    "https://example.invalid/api/admin/audit-log?startDate=2026-02-30"
  ));

  assert.equal(response.status, 400);
  assert.equal(route.calls.from.length, 0);
  assert.equal(route.calls.rpc.length, 0);
});

test("returns a stable page and a valid empty state from the RPC", async () => {
  const entries = Array.from({ length: 51 }, (_, index) => ({
    audit_identifier: String(51 - index),
    occurred_at: "2026-12-10T02:00:00.000Z",
    table_name: "app_user",
    action: "EDIT",
    actor: "superadmin@example.invalid",
    record_key: String(index),
  }));
  const route = loadRoute({ result: { data: entries, error: null } });
  const secondPage = await route.GET(new Request(
    "https://example.invalid/api/admin/audit-log?page=2"
  ));

  assert.equal(secondPage.body.entries.length, 1);
  assert.equal(secondPage.body.page, 2);
  assert.equal(secondPage.body.total, 51);
  assert.equal(secondPage.body.entries[0].audit_identifier, "1");

  const emptyRoute = loadRoute({ result: { data: [], error: null } });
  const empty = await emptyRoute.GET(new Request(
    "https://example.invalid/api/admin/audit-log"
  ));
  assert.deepEqual(empty.body, {
    entries: [],
    page: 1,
    pageSize: 50,
    total: 0,
    totalPages: 0,
  });
});

test("fails closed when the verified database query is unavailable", async () => {
  const route = loadRoute({
    result: { data: null, error: { code: "PGRST202" } },
  });
  const response = await route.GET(new Request("https://example.invalid/api/admin/audit-log"));

  assert.equal(response.status, 503);
  assert.match(response.body.error, /approved audit-query dependency/);
});
