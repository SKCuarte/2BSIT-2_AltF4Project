import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { NextResponse } from "next/server.js";
import ts from "typescript";
import {
  GOOGLE_PENDING_PARAM,
  GOOGLE_PENDING_VALUE,
  REGISTRATION_PENDING_MESSAGE,
} from "./registration-messages.mjs";

const require = createRequire(import.meta.url);

function transpile(relativePath) {
  const filename = fileURLToPath(new URL(`../${relativePath}`, import.meta.url));
  return {
    filename,
    js: ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
      fileName: filename,
    }).outputText,
  };
}

function loadGoogleCallback({ search, apiResult, signOutError = null }) {
  const hooks = [];
  const effects = [];
  const requests = [];
  const signOutCalls = [];
  const navigation = [];
  let hookIndex = 0;
  const supabase = {
    auth: {
      exchangeCodeForSession: async () => ({
        data: { session: { access_token: "google-access-token" } },
        error: null,
      }),
      signOut: async (options) => {
        signOutCalls.push(options);
        return { error: signOutError };
      },
    },
  };
  const imports = {
    react: {
      useEffect(effect) { effects.push(effect); },
      useRef(initial) {
        const index = hookIndex++;
        if (!(index in hooks)) hooks[index] = { current: initial };
        return hooks[index];
      },
      useState(initial) {
        const index = hookIndex++;
        if (!(index in hooks)) hooks[index] = initial;
        return [hooks[index], (value) => { hooks[index] = value; }];
      },
    },
    "next/link": { default: () => null },
    "next/navigation": {
      useRouter: () => ({ replace: (path) => navigation.push(path) }),
    },
    "@/lib/supabase": { getSupabaseClient: () => supabase },
    "@/lib/registration-messages.mjs": {
      REGISTRATION_PENDING_MESSAGE,
      GOOGLE_PENDING_PARAM,
      GOOGLE_PENDING_VALUE,
    },
  };
  const { js } = transpile("app/auth/callback/page.tsx");
  const loaded = { exports: {} };
  const window = { location: { search } };
  const fetch = async (path, options) => {
    requests.push({ path, options });
    return { ok: true, json: async () => apiResult };
  };
  new Function("require", "module", "exports", "window", "fetch", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports,
    window,
    fetch
  );
  const render = () => {
    hookIndex = 0;
    effects.length = 0;
    return loaded.exports.default();
  };
  return {
    render,
    effects,
    requests,
    signOutCalls,
    navigation,
  };
}

function loadGoogleRoute({ existingProfile = null, insertedProfile }) {
  const inserts = [];
  const authClient = {
    auth: {
      getUser: async () => ({
        data: {
          user: {
            id: "google-user-id",
            email: "ada@gmail.com",
            email_confirmed_at: "2026-12-01T00:00:00.000Z",
            user_metadata: { given_name: "Ada", family_name: "User" },
          },
        },
        error: null,
      }),
    },
  };
  const adminClient = {
    from() {
      const query = {
        select() { return query; },
        eq() { return query; },
        maybeSingle: async () => ({ data: existingProfile, error: null }),
        insert(values) { inserts.push(values); return query; },
        single: async () => ({ data: insertedProfile, error: null }),
      };
      return query;
    },
  };
  const imports = {
    "next/server": { NextResponse },
    "@supabase/supabase-js": {
      createClient: (_url, key) => key === "anon-key" ? authClient : adminClient,
    },
  };
  const { js } = transpile("app/api/register/google/route.ts");
  const loaded = { exports: {} };
  new Function("require", "module", "exports", "process", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports,
    { env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://localhost",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
      SUPABASE_SECRET_KEY: "service-key",
    } }
  );
  return { POST: loaded.exports.POST, inserts };
}

test("Google OAuth helper passes a distinct callback intent", async () => {
  const options = [];
  const imports = {
    "@/lib/supabase": {
      getSupabaseClient: () => ({
        auth: {
          signInWithOAuth: async (request) => {
            options.push(request);
            return { error: null };
          },
        },
      }),
    },
  };
  const { js } = transpile("lib/google-auth.ts");
  const loaded = { exports: {} };
  new Function("require", "module", "exports", "window", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports,
    { location: { origin: "http://localhost:3000" } }
  );
  await loaded.exports.startGoogleAuth("sign_in");
  await loaded.exports.startGoogleAuth("register");
  assert.deepEqual(options.map((option) => option.options.redirectTo), [
    "http://localhost:3000/auth/callback?intent=sign_in",
    "http://localhost:3000/auth/callback?intent=register",
  ]);
});

test("Google sign-in uses the cookie-backed browser client with PKCE", () => {
  const calls = [];
  const imports = {
    "@supabase/ssr": {
      createBrowserClient: (...args) => {
        calls.push(args);
        return { auth: {} };
      },
    },
  };
  const { js } = transpile("lib/supabase.ts");
  const loaded = { exports: {} };
  new Function("require", "module", "exports", "process", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports,
    { env: {
      NEXT_PUBLIC_SUPABASE_URL: "http://localhost",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    } }
  );
  loaded.exports.getSupabaseClient();
  assert.deepEqual(calls, [[
    "http://localhost",
    "anon-key",
    { auth: { flowType: "pkce", detectSessionInUrl: false } },
  ]]);
});

test("new Google registration is inserted as Pending without a registration email", async () => {
  const { POST, inserts } = loadGoogleRoute({
    insertedProfile: { approval_status: "Pending" },
  });
  const response = await POST(new Request("http://localhost/api/register/google", {
    method: "POST",
    headers: {
      authorization: "Bearer google-access-token",
      "content-type": "application/json",
    },
    body: JSON.stringify({ intent: "register" }),
  }));
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), {
    created: true,
    approvalStatus: "Pending",
  });
  assert.equal(inserts.length, 1);
  assert.equal(inserts[0].approval_status, "Pending");
});

test("existing Google account sign-in returns its profile without registering again", async () => {
  const { POST, inserts } = loadGoogleRoute({
    existingProfile: { approval_status: "Approved" },
  });
  const response = await POST(new Request("http://localhost/api/register/google", {
    method: "POST",
    headers: {
      authorization: "Bearer google-access-token",
      "content-type": "application/json",
    },
    body: JSON.stringify({ intent: "sign_in" }),
  }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    created: false,
    approvalStatus: "Approved",
  });
  assert.deepEqual(inserts, []);
});

test("new Google Pending registration returns to the Registration page without /approval-pending", async () => {
  const harness = loadGoogleCallback({
    search: "?code=google-code&intent=register",
    apiResult: { created: true, approvalStatus: "Pending" },
  });
  harness.render();
  harness.effects[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(harness.signOutCalls, [{ scope: "local" }]);
  assert.equal(harness.requests[0].path, "/api/register/google");
  assert.deepEqual(JSON.parse(harness.requests[0].options.body), {
    intent: "register",
  });
  assert.deepEqual(harness.navigation, ["/register?registration=submitted"]);
  assert.ok(!harness.navigation.some((path) => path.includes("approval-pending")));
});

test("Google login redirects existing approved accounts and signs out Pending accounts", async () => {
  const approved = loadGoogleCallback({
    search: "?code=google-code&intent=sign_in",
    apiResult: { created: false, approvalStatus: "Approved" },
  });
  approved.render();
  approved.effects[0]();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(approved.navigation, ["/dashboard"]);
  assert.deepEqual(approved.signOutCalls, []);
  assert.deepEqual(JSON.parse(approved.requests[0].options.body), {
    intent: "sign_in",
  });

  const pending = loadGoogleCallback({
    search: "?code=google-code&intent=sign_in",
    apiResult: { created: false, approvalStatus: "Pending" },
  });
  pending.render();
  pending.effects[0]();
  await new Promise((resolve) => setImmediate(resolve));
  const html = renderToStaticMarkup(pending.render());
  assert.deepEqual(pending.navigation, []);
  assert.deepEqual(pending.signOutCalls, [{ scope: "local" }]);
  assert.ok(html.includes("Your account is pending approval."));
  assert.ok(!html.includes(REGISTRATION_PENDING_MESSAGE));
});
