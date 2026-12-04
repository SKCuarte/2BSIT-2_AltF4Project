import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { NextResponse } from "next/server.js";
import ts from "typescript";
import { createPendingManualRegistration } from "./manual-registration.mjs";

const require = createRequire(import.meta.url);
const input = { firstName: "Ada", lastName: "User", email: "ada@gmail.com" };

function routeWithResult(result) {
  const filename = fileURLToPath(new URL("../app/api/register/manual/route.ts", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  const imports = {
    "next/server": { NextResponse },
    "@supabase/supabase-js": { createClient: () => ({}) },
    "@/lib/manual-registration.mjs": { createPendingManualRegistration: async () => result },
    "@/lib/registration-claim.mjs": { REGISTRATION_CLAIM_COOKIE: "claim" },
    "@/lib/role-lookup.mjs": { findActiveRoleId() {} },
    "@/lib/email-verification.mjs": { registrationEmailRedirect: () => "http://localhost/verify" },
  };
  const loaded = { exports: {} };
  new Function("require", "module", "exports", "process", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded, loaded.exports, { env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://localhost",
      SUPABASE_SECRET_KEY: "test",
      APP_BASE_URL: "http://localhost",
    } }
  );
  return loaded.exports.POST;
}

async function post(result) {
  const response = await routeWithResult(result)(new Request("http://localhost/api/register", {
    method: "POST", body: JSON.stringify(input),
  }));
  return {
    status: response.status,
    body: await response.json(),
    cookie: response.headers.get("set-cookie"),
    cache: response.headers.get("cache-control"),
  };
}

test("new and existing registrations have identical public responses", async () => {
  const created = await post({ status: 201, body: { authUserId: "id", approvalStatus: "Pending" } });
  const existing = await post({ status: 409, alreadyExists: true, body: { error: "existing" } });
  assert.deepEqual(existing, created);
  assert.equal(created.status, 202);
  assert.match(created.body.message, /^If registration can proceed/);
  assert.equal(created.cache, "no-store");
  assert.ok(created.cookie);
});

test("real registration failures remain explicit", async () => {
  const result = await post({ status: 503, body: { error: "Registration unavailable." } });
  assert.equal(result.status, 503);
  assert.deepEqual(result.body, { error: "Registration unavailable." });
});

test("each duplicate path is marked for the neutral public response", async () => {
  for (const kind of ["profile", "auth", "insert"]) {
    let invitations = 0;
    let cleanups = 0;
    const result = await createPendingManualRegistration(input, {
      findUserRoleId: async () => ({ roleId: 7 }),
      findProfileByEmail: async () => ({ profile: kind === "profile" ? { auth_user_id: "id" } : null }),
      inviteAuthUser: async () => {
        invitations += 1;
        return kind === "auth"
          ? { error: { code: "email_exists" } }
          : { user: { id: "created" } };
      },
      updateAuthUser: async () => ({ user: { id: "created" } }),
      insertProfile: async () => ({ error: { code: "23505" } }),
      deleteAuthUser: async () => { cleanups += 1; return {}; },
    });
    assert.equal(result.status, 409);
    assert.equal(result.alreadyExists, true);
    assert.equal(invitations, kind === "profile" ? 0 : 1);
    assert.equal(cleanups, kind === "insert" ? 1 : 0);
  }
});

function registrationPageHarness(
  statusResponse = { ok: false, status: 401 },
  registrationResponse = { ok: true, status: 202, body: { message: "If registration can proceed" } }
) {
  const states = [];
  const effects = [];
  const redirects = [];
  let hookIndex = 0;
  const imports = {
    react: {
      useState(initial) {
        const index = hookIndex++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (value) => { states[index] = value; }];
      },
      useCallback(callback) { return callback; },
      useEffect(callback) { effects.push(callback); },
    },
    "next/link": { default: () => null },
    "next/navigation": { useRouter: () => ({
      replace: (path) => redirects.push(path), refresh() {},
    }) },
  };
  const filename = fileURLToPath(new URL("../components/registration-form.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  const requests = [];
  const fetch = async (path, options) => {
    requests.push({ path, options });
    if (path === "/api/auth/approval-status") {
      return { json: async () => statusResponse.body ?? null, ...statusResponse };
    }
    return { ...registrationResponse, json: async () => registrationResponse.body };
  };
  const window = {
    setTimeout(callback) { callback(); return 1; },
    clearTimeout() {}, setInterval() { return 1; }, clearInterval() {},
  };
  new Function("require", "module", "exports", "window", "fetch", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded, loaded.exports, window, fetch
  );
  const render = () => { hookIndex = 0; effects.length = 0; return loaded.exports.RegistrationForm({}); };
  return { render, effects, redirects, requests };
}

function findElement(node, predicate) {
  if (!node || typeof node !== "object") return null;
  if (predicate(node)) return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findElement(child, predicate);
    if (found) return found;
  }
  return null;
}

test("successful registration goes to pending confirmation without requesting a setup token", async () => {
  const harness = registrationPageHarness();
  for (const [name, value] of [["firstName", "Ada"], ["lastName", "User"], ["email", "ada@gmail.com"]]) {
    const inputElement = findElement(harness.render(), (node) => node.props?.name === name);
    inputElement.props.onChange({ target: { value } });
  }
  const form = findElement(harness.render(), (node) => node.type === "form");
  await form.props.onSubmit({ preventDefault() {} });
  assert.deepEqual(harness.redirects, ["/approval-pending"]);
  assert.deepEqual(harness.requests.map(({ path }) => path), ["/api/register"]);
  assert.deepEqual(JSON.parse(harness.requests[0].options.body), {
    firstName: "Ada", lastName: "User", email: "ada@gmail.com",
  });
});

test("an approved registration status never redirects to tokenless password setup", async () => {
  const harness = registrationPageHarness({
    ok: true, status: 200, body: { status: "approved", needsPassword: true },
  });
  harness.render();
  harness.effects[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(harness.redirects, []);
  const message = findElement(harness.render(), (node) => node.props?.role === "status");
  assert.match(message.props.children, /approval email/);
});

test("a failed registration remains on the form and displays the error", async () => {
  const harness = registrationPageHarness(undefined, {
    ok: false, status: 503, body: { error: "Registration unavailable." },
  });
  const form = findElement(harness.render(), (node) => node.type === "form");
  await form.props.onSubmit({ preventDefault() {} });
  assert.deepEqual(harness.redirects, []);
  const message = findElement(harness.render(), (node) => node.props?.role === "status");
  assert.equal(message.props.children, "Registration unavailable.");
});
