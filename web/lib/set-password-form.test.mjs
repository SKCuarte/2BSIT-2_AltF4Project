import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);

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

function createFormHarness(fragment, validationError = null) {
  const states = [];
  let hookIndex = 0;
  let effect;
  const location = { hash: fragment, pathname: "/set-password", search: "?test=1" };
  const window = {
    location,
    history: {
      state: null,
      replaceState(_state, _title, url) {
        assert.equal(url, "/set-password?test=1");
        location.hash = "";
      },
    },
    addEventListener() {},
    removeEventListener() {},
  };
  const requests = [];
  const react = {
    useState(initial) {
      const index = hookIndex++;
      if (!(index in states)) states[index] = initial;
      return [states[index], (value) => { states[index] = value; }];
    },
    useRef(initial) {
      const index = hookIndex++;
      if (!(index in states)) states[index] = { current: initial };
      return states[index];
    },
    useEffect(callback) {
      hookIndex++;
      if (!effect) effect = callback;
    },
    useSyncExternalStore(_subscribe, getSnapshot) {
      hookIndex++;
      return getSnapshot();
    },
  };
  const jsx = (type, props) => ({ type, props });
  const imports = {
    react,
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "next/navigation": { useRouter: () => ({ replace() {}, refresh() {} }) },
    "@/components/password-visibility-toggle": { PasswordVisibilityToggle },
  };
  const filename = fileURLToPath(
    new URL("../components/set-password-form.tsx", import.meta.url)
  );
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  const fetch = async (_url, options) => {
    const body = JSON.parse(options.body);
    requests.push(body);
    if (body.action === "validate") {
      return {
        ok: !validationError,
        json: async () => validationError ? { error: validationError } : { valid: true },
      };
    }
    return { ok: true, json: async () => ({ redirect: "/login?notice=password_set" }) };
  };
  new Function("require", "module", "exports", "window", "fetch", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports,
    window,
    fetch
  );

  function render() {
    hookIndex = 0;
    return loaded.exports.SetPasswordForm();
  }

  return {
    location,
    requests,
    render,
    runEffect() { effect(); },
  };
}

async function submitAfterTyping(harness) {
  harness.render();
  harness.runEffect();
  // React Strict Mode can replay the mount effect.
  harness.runEffect();
  await new Promise((resolve) => setImmediate(resolve));
  let form = harness.render();
  findByName(form, "newPassword")
    .props.onChange({ target: { value: "test-password" } });
  form = harness.render();
  findByName(form, "confirmPassword")
    .props.onChange({ target: { value: "test-password" } });
  form = harness.render();
  await form.props.onSubmit({ preventDefault() {} });
}

test("setup token survives URL cleanup, effect replay, and form rerenders", async () => {
  const token = "test-setup-token";
  const harness = createFormHarness(`#setup_token=${token}`);
  await submitAfterTyping(harness);
  assert.equal(harness.location.hash, "");
  assert.deepEqual(harness.requests, [
    { action: "validate", setupToken: token },
    { password: "test-password", setupToken: token },
  ]);
});

test("missing, empty and duplicate tokens never display the password form", async () => {
  for (const fragment of ["", "#setup_token=", "#setup_token=first&setup_token=second"]) {
    const harness = createFormHarness(fragment);
    harness.render();
    harness.runEffect();
    await new Promise((resolve) => setImmediate(resolve));
    const result = harness.render();
    assert.equal(result.type, "p");
    assert.equal(result.props.role, "alert");
    assert.deepEqual(harness.requests, [{ action: "validate", setupToken: "" }]);
    assert.equal(harness.location.hash, "");
  }
});

test("invalid or expired tokens are rejected before displaying the form", async () => {
  const harness = createFormHarness("#setup_token=expired", "This password setup link is invalid or has expired.");
  harness.render();
  harness.runEffect();
  await new Promise((resolve) => setImmediate(resolve));
  const result = harness.render();
  assert.equal(result.type, "p");
  assert.match(result.props.children, /invalid or has expired/);
  assert.deepEqual(harness.requests, [{ action: "validate", setupToken: "expired" }]);
});

test("password visibility toggles independently without changing either value", async () => {
  const harness = createFormHarness("#setup_token=toggle-test");
  harness.render();
  harness.runEffect();
  await new Promise((resolve) => setImmediate(resolve));
  let form = harness.render();

  findByName(form, "newPassword")
    .props.onChange({ target: { value: "primary-secret" } });
  findByName(form, "confirmPassword")
    .props.onChange({ target: { value: "confirmation-secret" } });
  form = harness.render();

  let primaryToggle = findToggle(form, "new-password");
  let confirmationToggle = findToggle(form, "confirm-password");
  assert.equal(primaryToggle.props.type, "button");
  assert.equal(primaryToggle.props["aria-label"], "Show password");
  assert.equal(confirmationToggle.props["aria-label"], "Show password");
  primaryToggle.props.onClick();
  form = harness.render();

  assert.equal(findByName(form, "newPassword").props.type, "text");
  assert.equal(findByName(form, "newPassword").props.value, "primary-secret");
  assert.equal(findByName(form, "confirmPassword").props.type, "password");
  assert.equal(findByName(form, "confirmPassword").props.value, "confirmation-secret");
  primaryToggle = findToggle(form, "new-password");
  confirmationToggle = findToggle(form, "confirm-password");
  assert.equal(primaryToggle.props["aria-label"], "Hide password");
  confirmationToggle.props.onClick();
  form = harness.render();

  assert.equal(findByName(form, "newPassword").props.type, "text");
  assert.equal(findByName(form, "confirmPassword").props.type, "text");
  assert.equal(findByName(form, "newPassword").props.value, "primary-secret");
  assert.equal(findByName(form, "confirmPassword").props.value, "confirmation-secret");
});
