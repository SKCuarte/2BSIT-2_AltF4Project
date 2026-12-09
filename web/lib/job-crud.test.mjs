import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { NextRequest, NextResponse } from "next/server.js";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);

function loadRoute(relativePath, imports) {
  const filename = fileURLToPath(new URL(relativePath, root));
  const source = readFileSync(filename, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  const localRequire = (name) =>
    Object.hasOwn(imports, name) ? imports[name] : require(name);
  new Function("require", "module", "exports", js)(
    localRequire,
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

function request(path, method, body) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
        }),
  });
}

test("Job API requires a title and calls the authenticated RPC", async () => {
  const rpcCalls = [];
  const admin = {
    rpc: async (name, args) => {
      rpcCalls.push({ name, args });
      return { data: true, error: null };
    },
  };
  const access = {
    status: "ok",
    role: "Admin",
    authUserId: "auth-id",
    admin,
  };
  const imports = {
    "next/server": { NextRequest, NextResponse },
    "@/lib/require-right": {
      requireJobRight: async () => access,
    },
  };
  const route = loadRoute("app/api/jobs/route.ts", imports);

  const tooLong = await route.POST(
    request("/api/jobs", "POST", {
      job_code: "J-0001",
      job_description: "Engineer",
    })
  );
  assert.equal(tooLong.status, 400);
  assert.equal(rpcCalls.length, 0);

  const missingTitle = await route.POST(
    request("/api/jobs", "POST", {
      job_code: "J-001",
      job_description: "   ",
    })
  );
  assert.equal(missingTitle.status, 400);
  assert.equal(rpcCalls.length, 0);

  const missingEditedTitle = await route.PUT(
    request("/api/jobs", "PUT", {
      job_code: "J-001",
      job_description: "   ",
    })
  );
  assert.equal(missingEditedTitle.status, 400);
  assert.equal(rpcCalls.length, 0);

  const created = await route.POST(
    request("/api/jobs", "POST", {
      job_code: "J-001",
      job_description: "Engineer",
    })
  );
  assert.equal(created.status, 201);
  assert.equal(rpcCalls[0].name, "manage_job");
  assert.equal(rpcCalls[0].args.p_action, "ADD");
  assert.equal(rpcCalls[0].args.p_jobcode, "J-001");
  assert.equal(rpcCalls[0].args.p_jobdesc, "Engineer");
  assert.equal(rpcCalls[0].args.p_actor_auth_user_id, "auth-id");
});

test("Ordinary Users cannot restore Jobs through the item route", async () => {
  const imports = {
    "next/server": { NextRequest, NextResponse },
    "@/lib/require-right": {
      requireJobRight: async () => ({
        status: "ok",
        role: "User",
        authUserId: "auth-id",
        admin: { rpc: async () => ({ data: true, error: null }) },
      }),
    },
  };
  const route = loadRoute("app/api/jobs/[jobCode]/route.ts", imports);
  const response = await route.PATCH(
    request("/api/jobs/J-001", "PATCH", { is_deleted: false }),
    { params: Promise.resolve({ jobCode: "J-001" }) }
  );
  assert.equal(response.status, 403);
});

test("Job UI uses read-only immutable code and five/20-character limits", () => {
  const source = readFileSync(
    new URL("../components/job-list.tsx", import.meta.url),
    "utf8"
  );
  assert.match(source, /maxLength=\{5\}/);
  assert.match(source, /maxLength=\{20\}/);
  assert.match(source, /readOnly=\{form\.mode === "edit"\}/);
  assert.match(source, /Job Code/);
  assert.match(source, /Job Description <span aria-hidden="true">\*<\/span>/);
  assert.match(source, /placeholder="Job Description"[\s\S]*?required/);
  assert.doesNotMatch(source, /Status.*select|Stamp.*input/i);
});

test("Job migration preserves lowercase schema, triggers, and soft-delete behavior", () => {
  const migration = readFileSync(
    new URL("../../db/migrations/039_job_crud_rpc.sql", import.meta.url),
    "utf8"
  );
  const fixture = readFileSync(
    new URL("../../db/verification/ci_professor_schema.sql", import.meta.url),
    "utf8"
  );

  assert.match(migration, /public\.job/);
  assert.match(migration, /character varying\(5\)/);
  assert.match(migration, /job_bu_check/);
  assert.match(migration, /job_biu_stamp/);
  assert.match(migration, /job_biu_sync_status/);
  assert.match(migration, /job_aiu_audit/);
  assert.match(migration, /job_bd_block/);
  assert.match(migration, /job_bt_block/);
  assert.match(migration, /SET is_deleted = TRUE/);
  assert.match(migration, /SET is_deleted = FALSE/);
  assert.doesNotMatch(migration, /DROP TABLE|DROP COLUMN|TRUNCATE|DELETE FROM public\.job/i);

  const requiredTitleMigration = readFileSync(
    new URL("../../db/migrations/052_job_title_required.sql", import.meta.url),
    "utf8"
  );
  assert.match(requiredTitleMigration, /CREATE TRIGGER job_bi_require_title/);
  assert.match(requiredTitleMigration, /CREATE TRIGGER job_bu_require_title/);

  assert.match(fixture, /jobcode VARCHAR\(5\) NOT NULL PRIMARY KEY/i);
  assert.match(fixture, /jobcode VARCHAR\(5\) NOT NULL REFERENCES public\.job/i);
  assert.match(fixture, /CREATE TRIGGER job_biu_sync_status/i);
});
