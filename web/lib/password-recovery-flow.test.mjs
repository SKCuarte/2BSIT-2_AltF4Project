import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import * as authPolicy from "./auth-policy.mjs";
import { deriveApprovalSetupToken } from "./approval-notifications.mjs";
import * as recovery from "./password-recovery.mjs";

const require = createRequire(import.meta.url);
const claims = {
  sub: "user-id", iss: "https://auth.example/auth/v1",
  aud: "authenticated", role: "authenticated",
  amr: [{ method: "recovery", timestamp: 1 }],
};

function PasswordVisibilityToggle({ inputId, visible, onToggle, disabled }) {
  return {
    type: "button",
    props: {
      type: "button",
      "aria-controls": inputId,
      "aria-label": visible ? "Hide password" : "Show password",
      "aria-pressed": visible,
      disabled,
      onClick: onToggle,
    },
  };
}

function findByName(node, name) {
  if (!node || typeof node !== "object") return null;
  if (node.props?.name === name) return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findByName(child, name);
    if (found) return found;
  }
  return null;
}

function findToggle(node, inputId) {
  if (!node || typeof node !== "object") return null;
  if (node.type === PasswordVisibilityToggle && node.props?.inputId === inputId) {
    return node.type(node.props);
  }
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findToggle(child, inputId);
    if (found) return found;
  }
  return null;
}

function load(path, imports, globals = {}) {
  const filename = fileURLToPath(new URL(path, import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", ...Object.keys(globals), js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded, loaded.exports, ...Object.values(globals)
  );
  return loaded.exports;
}

function routeHarness(options = {}) {
  const calls = [];
  const auth = {
    getClaims: async () => ({
      data: options.claimError ? null : { claims: options.claims ?? claims },
      error: options.claimError ?? null,
    }),
    admin: { signOut: async () => {
      calls.push("signOut");
      return { error: options.signOutError ?? null };
    } },
  };
  const imports = {
    "@supabase/supabase-js": { createClient: () => ({ auth }) },
    "next/server": { NextResponse: { json: (body, init) => Response.json(body, init) } },
    "@/lib/password-recovery.mjs": recovery,
    "@/lib/auth-policy.mjs": authPolicy,
    "@/lib/supabase-admin": {
      getSupabaseServerConfig: () => ({}),
      createSupabaseAdminClient: () => ({
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: options.profile ?? {
                  status: "Active", approval_status: "Approved", is_blocked: false,
                },
                error: options.profileError ?? null,
              }),
            }),
          }),
        }),
        auth: { admin: { getUserById: async () => ({
          data: { user: { app_metadata: { must_change_password: options.mustChangePassword ?? false } } },
          error: options.authUserError ?? null,
        }) } },
      }),
    },
  };
  const fakeFetch = async (_url, init) => {
    calls.push({ method: init.method, body: JSON.parse(init.body) });
    if (options.networkError) throw new Error("offline");
    return new Response(null, { status: options.status ?? 200 });
  };
  const route = load("../app/api/auth/reset-password/route.ts", imports, {
    fetch: fakeFetch,
    process: { env: {
      NEXT_PUBLIC_SUPABASE_URL: "https://auth.example",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-key",
    } },
  });
  return { calls, post: (authorization = "Bearer access.token.test", body = { password: "valid-password" }) =>
    route.POST(new Request("http://localhost/api/auth/reset-password", {
      method: "POST", headers: authorization ? { authorization } : {},
      body: JSON.stringify(body),
    })) };
}

test("reset endpoint rejects missing, non-recovery, forged and wrong-issuer sessions", async (t) => {
  const cases = [
    ["missing bearer", {}, "", 401],
    ["ordinary login", { claims: { ...claims, amr: [{ method: "password" }] } }, undefined, 403],
    ["implicit OTP", { claims: { ...claims, amr: [{ method: "otp" }] } }, undefined, 403],
    ["forged or expired token", { claimError: new Error("invalid") }, undefined, 403],
    ["wrong issuer", { claims: { ...claims, iss: "https://other.example/auth/v1" } }, undefined, 403],
    ["wrong audience", { claims: { ...claims, aud: "anon" } }, undefined, 403],
  ];
  for (const [label, options, token, status] of cases) {
    await t.test(label, async () => {
      const harness = routeHarness(options);
      assert.equal((await harness.post(token)).status, status);
      assert.deepEqual(harness.calls, []);
    });
  }
});

test("approval setup links are not accepted as password recovery sessions", async () => {
  const approvalToken = deriveApprovalSetupToken(
    "371ce88b-35f6-4bbc-a174-e6c29cfedd44",
    0,
    "test-approval-secret-for-unit-tests"
  );
  const harness = routeHarness({ claimError: new Error("not a recovery JWT") });
  const response = await harness.post(`Bearer ${approvalToken}`);
  assert.equal(response.status, 403);
  assert.deepEqual(harness.calls, []);
});

test("recovery cannot bypass approval or first-time password setup", async () => {
  for (const options of [
    { profile: { status: "Active", approval_status: "Pending", is_blocked: false } },
    { mustChangePassword: true },
    { profile: { status: "Inactive", approval_status: "Approved", is_blocked: false } },
    { profile: { status: "Active", approval_status: "Approved", is_blocked: true } },
  ]) {
    const harness = routeHarness(options);
    assert.equal((await harness.post()).status, 403);
    assert.deepEqual(harness.calls, []);
  }
});

test("recovery fails closed if eligibility cannot be checked", async () => {
  for (const options of [
    { profileError: { code: "unavailable" } },
    { authUserError: { status: 503 } },
  ]) {
    const harness = routeHarness(options);
    assert.equal((await harness.post()).status, 503);
    assert.deepEqual(harness.calls, []);
  }
});

test("reset endpoint updates only a verified recovery session and closes it", async () => {
  const harness = routeHarness();
  const response = await harness.post();
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { updated: true, sessionClosed: true });
  assert.deepEqual(harness.calls, [
    { method: "PUT", body: { password: "valid-password" } }, "signOut",
  ]);
});

test("a failed update leaves the recovery session available for retry", async () => {
  const harness = routeHarness({ status: 422 });
  assert.equal((await harness.post()).status, 400);
  assert.deepEqual(harness.calls, [{ method: "PUT", body: { password: "valid-password" } }]);
});

test("revocation failure reports a successful update without pretending the session closed", async () => {
  const harness = routeHarness({ signOutError: { status: 500 } });
  const response = await harness.post();
  assert.deepEqual(await response.json(), { updated: true, sessionClosed: false });
});

test("uncertain update does not revoke the recovery session", async () => {
  const harness = routeHarness({ networkError: true });
  assert.equal((await harness.post()).status, 503);
  assert.equal(harness.calls.length, 1);
});

test("an Auth server error is reported as an uncertain update", async () => {
  const harness = routeHarness({ status: 500 });
  assert.equal((await harness.post()).status, 503);
  assert.equal(harness.calls.length, 1);
});

function callbackHarness(search, hash = "", options = {}) {
  const state = [];
  let index = 0;
  let effect;
  const calls = [];
  const location = {
    search, hash, pathname: "/auth/recovery-callback",
    replace: (target) => calls.push(["redirect", target]),
  };
  const window = {
    location,
    history: { state: null, replaceState: () => calls.push(["cleanup"]) },
  };
  const auth = {
    exchangeCodeForSession: async (code) => {
      calls.push(["exchange", code]);
      if (options.throwError) throw new Error("sensitive provider detail");
      return options.exchangeError
        ? { data: { session: null }, error: new Error("invalid") }
        : { data: { session: { access_token: "access" } }, error: null };
    },
    getClaims: async () => ({
      data: { claims: options.claims ?? claims }, error: null,
    }),
    signOut: async () => { calls.push(["signOut"]); return { error: null }; },
  };
  const react = {
    useRef(initial) { const i = index++; return state[i] ??= { current: initial }; },
    useState(initial) { const i = index++; state[i] ??= initial; return [state[i], (value) => { state[i] = value; }]; },
    useEffect(callback) { index++; effect = callback; },
  };
  const jsx = (type, props) => ({ type, props });
  const imports = {
    react, "react/jsx-runtime": { jsx, jsxs: jsx }, "next/link": { default: "a" },
    "@/components/landing-page": { LandingPage: () => null },
    "@/lib/password-recovery.mjs": recovery,
    "@/lib/supabase": { getSupabaseClient: () => ({ auth }) },
  };
  const component = load("../app/auth/recovery-callback/page.tsx", imports, { window });
  component.default();
  return { calls, state, effect: () => effect() };
}

function recoveryLinkErrorRedirectHarness(search, hash) {
  let effect;
  const calls = [];
  const react = {
    useEffect(callback) { effect = callback; },
  };
  const window = {
    location: {
      search,
      hash,
      replace: (target) => calls.push(target),
    },
  };
  const component = load(
    "../components/recovery-link-error-redirect.tsx",
    {
      react,
      "@/lib/password-recovery.mjs": recovery,
    },
    { window }
  );
  component.RecoveryLinkErrorRedirect();
  return { calls, effect: () => effect() };
}

test("expired recovery errors on dashboard redirect to the recovery error screen", () => {
  for (const [search, hash] of [
    ["", "#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid"],
    ["?error_code=otp_expired", ""],
  ]) {
    const harness = recoveryLinkErrorRedirectHarness(search, hash);
    harness.effect();
    assert.deepEqual(harness.calls, [
      "/auth/recovery-callback?error_code=otp_expired",
    ]);
  }
});

function rootRecoveryRedirectHarness(search, hash = "") {
  let effect;
  const calls = [];
  const react = {
    useEffect(callback) { effect = callback; },
  };
  const window = {
    location: {
      search,
      hash,
      origin: "https://app.example",
      replace: (target) => calls.push(target),
    },
  };
  const component = load(
    "../components/recovery-callback-redirect.tsx",
    {
      react,
      "@/lib/password-recovery.mjs": recovery,
    },
    { window }
  );
  component.RecoveryCallbackRedirect();
  return { calls, effect: () => effect() };
}

test("root redirects a single recovery code to the recovery callback", () => {
  const harness = rootRecoveryRedirectHarness("?code=verified-code&source=email");
  harness.effect();
  assert.deepEqual(harness.calls, [
    "/auth/recovery-callback?code=verified-code",
  ]);
});

test("root redirects expired recovery errors and ignores unrelated or ambiguous codes", () => {
  const expired = rootRecoveryRedirectHarness(
    "",
    "#error=access_denied&error_code=otp_expired"
  );
  expired.effect();
  assert.deepEqual(expired.calls, [
    "/auth/recovery-callback?error_code=otp_expired",
  ]);

  for (const search of ["?campaign=summer", "?code=first&code=second"]) {
    const harness = rootRecoveryRedirectHarness(search);
    harness.effect();
    assert.deepEqual(harness.calls, []);
  }
});

test("unrelated dashboard query and fragment values do not redirect", () => {
  const harness = recoveryLinkErrorRedirectHarness(
    "?tab=reports",
    "#section=summary"
  );
  harness.effect();
  assert.deepEqual(harness.calls, []);
});

test("dashboard layout mounts the recovery error redirect handler", () => {
  const RecoveryLinkErrorRedirect = () => ({ type: "recovery-error-redirect" });
  const layout = load(
    "../app/dashboard/layout.tsx",
    {
      "@/components/recovery-link-error-redirect": { RecoveryLinkErrorRedirect },
      "react/jsx-runtime": {
        Fragment: "fragment",
        jsx: (type, props) => ({ type, props }),
        jsxs: (type, props) => ({ type, props }),
      },
    }
  );
  const tree = layout.default({ children: "dashboard" });
  assert.equal(tree.type, "fragment");
  assert.equal(tree.props.children[0].type, RecoveryLinkErrorRedirect);
  assert.equal(tree.props.children[1], "dashboard");
});

test("homepage mounts the recovery callback redirect", () => {
  const RecoveryCallbackRedirect = () => ({ type: "recovery-callback-redirect" });
  const LandingPage = () => ({ type: "landing-page" });
  const page = load(
    "../app/page.tsx",
    {
      "@/components/landing-page": { LandingPage },
      "@/components/recovery-callback-redirect": { RecoveryCallbackRedirect },
      "react/jsx-runtime": {
        Fragment: "fragment",
        jsx: (type, props) => ({ type, props }),
        jsxs: (type, props) => ({ type, props }),
      },
    }
  );
  const tree = page.default();
  assert.equal(tree.type, "fragment");
  assert.equal(tree.props.children[0].type, RecoveryCallbackRedirect);
  assert.equal(tree.props.children[1].type, LandingPage);
});

test("PKCE recovery callback exchanges a code only once under effect replay", async () => {
  const harness = callbackHarness("?code=once");
  const cleanup = harness.effect();
  cleanup();
  harness.effect();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(harness.calls, [
    ["exchange", "once"], ["cleanup"], ["redirect", "/reset-password"],
  ]);
});

test("callback rejects malformed, reused and non-recovery callbacks", async () => {
  for (const [search, hash, options, expected] of [
    ["?code=a&code=b", "", {}, []],
    ["?token_hash=hash&type=recovery", "", {}, []],
    ["", "#access_token=a&refresh_token=b&type=recovery", {}, []],
    ["?error_code=otp_expired", "", {}, []],
    ["?code=used", "", { exchangeError: true }, [["exchange", "used"], ["cleanup"]]],
    ["?code=failed", "", { throwError: true }, [["exchange", "failed"], ["cleanup"]]],
    ["?code=login", "", { claims: { ...claims, amr: [{ method: "password" }] } },
      [["exchange", "login"], ["cleanup"], ["signOut"]]],
  ]) {
    const harness = callbackHarness(search, hash, options);
    harness.effect();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(harness.calls, expected);
    assert.equal(harness.state[1].status, "error");
    assert.doesNotMatch(harness.state[1].message, /sensitive provider detail/);
  }
});

function formHarness(statuses) {
  const states = [];
  let index = 0;
  let effect;
  const calls = [];
  const auth = {
    getSession: async () => ({ data: { session: { access_token: "access" } }, error: null }),
    getClaims: async () => ({ data: { claims }, error: null }),
    signOut: async () => { calls.push("signOut"); return { error: null }; },
  };
  const react = {
    useState(initial) { const i = index++; if (!(i in states)) states[i] = initial; return [states[i], (value) => { states[i] = value; }]; },
    useEffect(callback) { index++; effect = callback; },
  };
  const jsx = (type, props) => ({ type, props });
  const imports = {
    react, "react/jsx-runtime": { jsx, jsxs: jsx }, "next/link": { default: "a" },
    "next/navigation": { useRouter: () => ({ replace: (target) => calls.push(target), refresh() {} }) },
    "@/lib/password-recovery.mjs": recovery,
    "@/components/password-visibility-toggle": { PasswordVisibilityToggle },
    "@/lib/supabase": { getSupabaseClient: () => ({ auth }) },
  };
  const fetch = async () => {
    calls.push("update");
    const status = statuses.shift();
    return Response.json({ sessionClosed: status === 200 }, { status });
  };
  const window = {
    sessionStorage: { removeItem: (key) => calls.push(["clear", key]) },
  };
  const component = load("../components/reset-password-form.tsx", imports, { fetch, window });
  return {
    calls, states,
    render() { index = 0; return component.ResetPasswordForm(); },
    effect() { effect(); },
  };
}

test("failed password update remains retryable; success clears recovery UI and signs out", async () => {
  const harness = formHarness([400, 200]);
  harness.render();
  harness.effect();
  await new Promise((resolve) => setImmediate(resolve));
  let form = harness.render();
  findByName(form, "newPassword")
    .props.onChange({ target: { value: "valid-password" } });
  form = harness.render();
  findByName(form, "confirmPassword")
    .props.onChange({ target: { value: "valid-password" } });
  form = harness.render();
  await form.props.onSubmit({ preventDefault() {} });
  assert.equal(harness.states[0], "ready");
  assert.deepEqual(harness.calls, ["update"]);
  form = harness.render();
  await form.props.onSubmit({ preventDefault() {} });
  assert.equal(harness.states[0], "invalid");
  assert.deepEqual(harness.calls, [
    "update", "update", ["clear", recovery.PASSWORD_RECOVERY_STORAGE_KEY],
    "signOut", "/login?notice=password_reset",
  ]);
});

test("reset password visibility preserves the new password value", async () => {
  const harness = formHarness([]);
  harness.render();
  harness.effect();
  await new Promise((resolve) => setImmediate(resolve));
  let form = harness.render();
  findByName(form, "newPassword")
    .props.onChange({ target: { value: "reset-secret" } });
  form = harness.render();

  let toggle = findToggle(form, "reset-new-password");
  assert.equal(toggle.props.type, "button");
  assert.equal(toggle.props["aria-label"], "Show password");
  toggle.props.onClick();
  form = harness.render();

  assert.equal(findByName(form, "newPassword").props.type, "text");
  assert.equal(findByName(form, "newPassword").props.value, "reset-secret");
  toggle = findToggle(form, "reset-new-password");
  assert.equal(toggle.props["aria-label"], "Hide password");
  toggle.props.onClick();
  form = harness.render();
  assert.equal(findByName(form, "newPassword").props.type, "password");
  assert.equal(findByName(form, "newPassword").props.value, "reset-secret");
});
