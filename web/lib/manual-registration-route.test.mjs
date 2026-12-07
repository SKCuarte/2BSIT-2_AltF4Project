import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { NextResponse } from "next/server.js";
import ts from "typescript";
import { createPendingManualRegistration } from "./manual-registration.mjs";
import {
  REGISTRATION_PENDING_MESSAGE,
  REGISTRATION_ROLE_NOTE,
} from "./registration-messages.mjs";

const require = createRequire(import.meta.url);
const input = { firstName: "Ada", lastName: "User", email: "ada@gmail.com" };

function routeWithResult(result, options = {}) {
  const {
    createClient = () => ({}),
    createPendingRegistration = async () => result,
    findActiveRoleId = () => {},
  } = options;
  const filename = fileURLToPath(new URL("../app/api/register/manual/route.ts", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  const imports = {
    "next/server": { NextResponse },
    "@supabase/supabase-js": { createClient },
    "@/lib/manual-registration.mjs": { createPendingManualRegistration: createPendingRegistration },
    "@/lib/registration-claim.mjs": { REGISTRATION_CLAIM_COOKIE: "claim" },
    "@/lib/registration-messages.mjs": { REGISTRATION_PENDING_MESSAGE },
    "@/lib/google-auth": { startGoogleAuth: async () => {} },
    "@/lib/role-lookup.mjs": { findActiveRoleId },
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

async function post(result, email = input.email) {
  const response = await routeWithResult(result)(new Request("http://localhost/api/register", {
    method: "POST", body: JSON.stringify({ ...input, email }),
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
  assert.equal(created.body.message, REGISTRATION_PENDING_MESSAGE);
  assert.equal(created.cache, "no-store");
  assert.ok(created.cookie);
});

test("real registration failures remain explicit", async () => {
  const result = await post({ status: 503, body: { error: "Registration unavailable." } });
  assert.equal(result.status, 503);
  assert.deepEqual(result.body, { error: "Registration unavailable." });
});

test("manual registration creates a Pending profile without default permission grants", async () => {
  const databaseCalls = [];
  const admin = {
    auth: {
      admin: {
        createUser: async () => ({
          data: { user: { id: "created-auth-user" } },
          error: null,
        }),
        updateUserById: async (id) => ({
          data: { user: { id } },
          error: null,
        }),
        deleteUser: async () => ({ error: null }),
      },
    },
    from(table) {
      const call = { table, operation: "select" };
      databaseCalls.push(call);
      const query = {
        select() {
          return query;
        },
        eq() {
          return query;
        },
        maybeSingle() {
          return Promise.resolve({ data: null, error: null });
        },
        insert(profile) {
          call.operation = "insert";
          call.profile = profile;
          return query;
        },
        single() {
          return Promise.resolve({
            data: {
              auth_user_id: call.profile.auth_user_id,
              approval_status: call.profile.approval_status,
            },
            error: null,
          });
        },
      };
      return query;
    },
  };
  const postRegistration = routeWithResult(null, {
    createClient: () => admin,
    createPendingRegistration: createPendingManualRegistration,
    findActiveRoleId: async () => ({ roleId: 7 }),
  });
  const response = await postRegistration(new Request("http://localhost/api/register/manual", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  }));
  const insertedProfile = databaseCalls.find((call) => call.operation === "insert");

  assert.equal(response.status, 202);
  assert.deepEqual(
    databaseCalls.map(({ table, operation }) => [table, operation]),
    [["app_user", "select"], ["app_user", "insert"]]
  );
  assert.equal(
    databaseCalls.some((call) => call.table === "user_permission"),
    false
  );
  assert.equal(insertedProfile.profile.approval_status, "Pending");
});

test("each duplicate path is marked for the neutral public response", async () => {
  for (const kind of ["profile", "auth", "insert"]) {
    let identities = 0;
    let cleanups = 0;
    const result = await createPendingManualRegistration(input, {
      findUserRoleId: async () => ({ roleId: 7 }),
      findProfileByEmail: async () => ({ profile: kind === "profile" ? { auth_user_id: "id" } : null }),
      createAuthUser: async () => {
        identities += 1;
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
    assert.equal(identities, kind === "profile" ? 0 : 1);
    assert.equal(cleanups, kind === "insert" ? 1 : 0);
  }
});

function registrationPageHarness(
  statusResponse = { ok: false, status: 401 },
  registrationResponse = { ok: true, status: 202, body: { message: REGISTRATION_PENDING_MESSAGE } },
  search = ""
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
    "@/lib/google-auth": {
      startGoogleAuth: async (intent) => googleAuthIntents.push(intent),
    },
    "@/lib/registration-messages.mjs": {
      REGISTRATION_PENDING_MESSAGE,
      REGISTRATION_ROLE_NOTE,
      GOOGLE_PENDING_PARAM: "registration",
      GOOGLE_PENDING_VALUE: "submitted",
    },
    "@/components/google-brand-mark": { GoogleBrandMark: () => null },
  };
  const filename = fileURLToPath(new URL("../components/registration-form.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  const requests = [];
  const googleAuthIntents = [];
  const fetch = async (path, options) => {
    requests.push({ path, options });
    if (path === "/api/auth/approval-status") {
      return { json: async () => statusResponse.body ?? null, ...statusResponse };
    }
    return { ...registrationResponse, json: async () => registrationResponse.body };
  };
  const window = {
    location: { search },
    setTimeout(callback) { callback(); return 1; },
    clearTimeout() {}, setInterval() { return 1; }, clearInterval() {},
  };
  new Function("require", "module", "exports", "window", "fetch", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded, loaded.exports, window, fetch
  );
  const render = () => { hookIndex = 0; effects.length = 0; return loaded.exports.RegistrationForm({}); };
  return { render, effects, redirects, requests, googleAuthIntents };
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

test("successful registration shows the inline pending message without redirecting", async () => {
  const harness = registrationPageHarness();
  for (const [name, value] of [["firstName", "Ada"], ["lastName", "User"], ["email", "ada@gmail.com"]]) {
    const inputElement = findElement(harness.render(), (node) => node.props?.name === name);
    inputElement.props.onChange({ target: { value } });
  }
  const form = findElement(harness.render(), (node) => node.type === "form");
  await form.props.onSubmit({ preventDefault() {} });
  assert.deepEqual(harness.redirects, []);
  assert.deepEqual(harness.requests.map(({ path }) => path), ["/api/register"]);
  assert.deepEqual(JSON.parse(harness.requests[0].options.body), {
    firstName: "Ada", lastName: "User", email: "ada@gmail.com",
  });
  const tree = harness.render();
  const notice = findElement(tree, (node) => node.props?.role === "status");
  assert.match(notice.props.className, /\binfo\b/);
  assert.doesNotMatch(notice.props.className, /error/);
  const html = renderToStaticMarkup(tree);
  assert.ok(html.includes(REGISTRATION_PENDING_MESSAGE));
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
});

test("returning from a new Google Pending registration shows the same inline message", async () => {
  const harness = registrationPageHarness(undefined, undefined, "?registration=submitted");
  harness.render();
  harness.effects[1]();
  const tree = harness.render();
  assert.ok(renderToStaticMarkup(tree).includes(REGISTRATION_PENDING_MESSAGE));
  assert.match(findElement(tree, (node) => node.props?.role === "status").props.className, /\binfo\b/);
  assert.deepEqual(harness.redirects, []);
});

test("the legacy approval-pending route only redirects to the Registration page", () => {
  const filename = fileURLToPath(new URL("../app/approval-pending/page.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  const redirects = [];
  new Function("require", "module", "exports", js)(
    (name) => name === "next/navigation"
      ? { redirect: (path) => redirects.push(path) }
      : require(name),
    loaded, loaded.exports
  );
  loaded.exports.default();
  assert.deepEqual(redirects, ["/register"]);
});

test("no registration source navigates to /approval-pending", () => {
  for (const file of [
    "../components/registration-form.tsx",
    "../app/auth/callback/page.tsx",
    "../app/api/register/manual/route.ts",
    "../app/api/register/google/route.ts",
  ]) {
    const source = readFileSync(fileURLToPath(new URL(file, import.meta.url)), "utf8");
    assert.doesNotMatch(source, /approval-pending/, file);
  }
});

test("pending status polling shows the exact registration message", async () => {
  const harness = registrationPageHarness({
    ok: true, status: 200, body: { status: "pending", needsPassword: true },
  });
  harness.render();
  harness.effects[0]();
  await new Promise((resolve) => setImmediate(resolve));
  const message = findElement(harness.render(), (node) => node.props?.role === "status");
  assert.ok(renderToStaticMarkup(message).includes(REGISTRATION_PENDING_MESSAGE));
  assert.match(message.props.className, /\binfo\b/);
});

test("registration form no longer shows the obsolete email-verification instruction", () => {
  const html = renderToStaticMarkup(registrationPageHarness().render());
  assert.doesNotMatch(html, /Verify your email first/i);
  assert.doesNotMatch(html, /verify your email/i);
});

test("registration form shows the exact role note, an Email address field, and no role selector", () => {
  const html = renderToStaticMarkup(registrationPageHarness().render());
  assert.ok(html.includes(REGISTRATION_ROLE_NOTE));
  assert.ok(html.indexOf(REGISTRATION_ROLE_NOTE) < html.indexOf('for="first-name"'));
  assert.equal(
    REGISTRATION_ROLE_NOTE,
    "New accounts are created as User. Superadmin and Admin roles can only be assigned by existing administrators."
  );
  assert.match(html, /<label for="email">Email address<\/label>/);
  assert.match(html, /placeholder="Email address"/);
  assert.doesNotMatch(html, /Gmail/i);
  assert.doesNotMatch(html, /<select/);
  const pattern = html.match(/pattern="([^"]+)"/)[1];
  assert.ok(new RegExp(pattern).test("ada@example.org"));
  assert.ok(new RegExp(pattern).test("ada@mail.company.co.uk"));
  assert.ok(!new RegExp(pattern).test("ada@localhost"));
});

test("manual registration accepts non-Gmail emails and still rejects malformed ones", async () => {
  const created = { status: 201, body: { authUserId: "id", approvalStatus: "Pending" } };
  for (const email of ["ada@example.org", "Ada.User+x@mail.company.co.uk", "ada@outlook.com"]) {
    assert.equal((await post(created, email)).status, 202, email);
  }
  for (const email of ["ada@localhost", "ada@", "@example.com", "ada example@x.com", "ada@-x.com"]) {
    assert.equal((await post(created, email)).status, 400, email);
  }
});

test("registration form exposes the Google registration action", async () => {
  const harness = registrationPageHarness();
  const button = findElement(
    harness.render(),
    (node) => node.props?.["aria-label"] === "Continue with Google"
  );
  await button.props.onClick();
  assert.deepEqual(harness.googleAuthIntents, ["register"]);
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
