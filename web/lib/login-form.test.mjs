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

function findForm(node) {
  if (!node || typeof node !== "object") return null;
  if (node.type === "form") return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const form = findForm(child);
    if (form) return form;
  }
  return null;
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

test("successful login navigates to the dashboard after the response completes", async () => {
  const navigationCalls = [];
  const events = [];
  let hookIndex = 0;
  const state = [];
  const imports = {
    react: {
      useState(initial) {
        const index = hookIndex++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value) => { state[index] = value; }];
      },
    },
    "next/link": { default: () => null },
    "next/navigation": {
      useSearchParams: () => new URLSearchParams(),
    },
    "@/lib/google-auth": { startGoogleAuth: async () => {} },
    "@/components/google-brand-mark": { GoogleBrandMark: () => null },
    "@/components/password-visibility-toggle": { PasswordVisibilityToggle },
  };
  const filename = fileURLToPath(new URL("../components/login-form.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  const originalFetch = globalThis.fetch;
  const originalWindow = globalThis.window;
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: { location: { assign: (path) => navigationCalls.push(["assign", path]) } },
  });
  let finishResponse;
  globalThis.fetch = () => new Promise((resolve) => {
    finishResponse = () => {
      events.push("response-complete");
      resolve({
        ok: true,
        json: () => {
          events.push("response-body-read");
          return new Promise(() => {});
        },
      });
    };
  });

  try {
    hookIndex = 0;
    const form = findForm(loaded.exports.LoginForm({}));
    const submission = form.props.onSubmit({ preventDefault() {} });
    assert.deepEqual(events, []);
    assert.deepEqual(navigationCalls, []);
    finishResponse();
    await submission;
  } finally {
    globalThis.fetch = originalFetch;
    if (originalWindow === undefined) {
      delete globalThis.window;
    } else {
      Object.defineProperty(globalThis, "window", {
        configurable: true,
        value: originalWindow,
      });
    }
  }

  assert.deepEqual(events, ["response-complete"]);
  assert.deepEqual(navigationCalls, [["assign", "/dashboard"]]);
});

test("login form exposes the Google sign-in action", async () => {
  const googleIntents = [];
  let hookIndex = 0;
  const state = [];
  const imports = {
    react: {
      useState(initial) {
        const index = hookIndex++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value) => { state[index] = value; }];
      },
    },
    "next/link": { default: () => null },
    "next/navigation": {
      useSearchParams: () => new URLSearchParams(),
    },
    "@/lib/google-auth": {
      startGoogleAuth: async (intent) => googleIntents.push(intent),
    },
    "@/components/google-brand-mark": { GoogleBrandMark: () => null },
    "@/components/password-visibility-toggle": { PasswordVisibilityToggle },
  };
  const filename = fileURLToPath(new URL("../components/login-form.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  hookIndex = 0;
  const button = findButton(loaded.exports.LoginForm({}));
  assert.equal(button.props["aria-label"], "Continue with Google");
  await button.props.onClick();
  assert.deepEqual(googleIntents, ["sign_in"]);
});

test("login password visibility preserves the entered value", () => {
  let hookIndex = 0;
  const state = [];
  const imports = {
    react: {
      useState(initial) {
        const index = hookIndex++;
        if (!(index in state)) state[index] = initial;
        return [state[index], (value) => { state[index] = value; }];
      },
    },
    "next/link": { default: () => null },
    "next/navigation": {
      useSearchParams: () => new URLSearchParams(),
    },
    "@/lib/google-auth": { startGoogleAuth: async () => {} },
    "@/components/google-brand-mark": { GoogleBrandMark: () => null },
    "@/components/password-visibility-toggle": { PasswordVisibilityToggle },
  };
  const filename = fileURLToPath(new URL("../components/login-form.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  const render = () => {
    hookIndex = 0;
    return loaded.exports.LoginForm({});
  };

  let form = findForm(render());
  findByName(form, "password").props.onChange({ target: { value: "login-secret" } });
  form = findForm(render());
  assert.equal(findByName(form, "password").props.type, "password");
  let toggle = findToggle(form, "login-password");
  assert.equal(toggle.props["aria-label"], "Show password");
  toggle.props.onClick();

  form = findForm(render());
  assert.equal(findByName(form, "password").props.type, "text");
  assert.equal(findByName(form, "password").props.value, "login-secret");
  toggle = findToggle(form, "login-password");
  assert.equal(toggle.props["aria-label"], "Hide password");
  toggle.props.onClick();
  form = findForm(render());
  assert.equal(findByName(form, "password").props.type, "password");
  assert.equal(findByName(form, "password").props.value, "login-secret");
});

function findButton(node) {
  if (!node || typeof node !== "object") return null;
  if (node.type === "button" && node.props?.["aria-label"] === "Continue with Google") return node;
  const children = node.props?.children;
  for (const child of Array.isArray(children) ? children : [children]) {
    const found = findButton(child);
    if (found) return found;
  }
  return null;
}
