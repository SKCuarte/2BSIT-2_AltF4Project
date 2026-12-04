import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);

function findAll(node, predicate) {
  if (!node || typeof node !== "object") return [];
  const children = node.props?.children;
  return [
    ...(predicate(node) ? [node] : []),
    ...(Array.isArray(children) ? children : [children]).flatMap((child) =>
      findAll(child, predicate)
    ),
  ];
}

function homeHarness() {
  let mode = null;
  let effect;
  const dialog = {
    open: false,
    showModal() { this.open = true; },
    close() { this.open = false; },
  };
  const Link = () => null;
  const LoginForm = () => null;
  const RegistrationForm = () => null;
  const ForgotPasswordForm = () => null;
  const imports = {
    react: {
      Suspense: ({ children }) => children,
      useState: () => [mode, (value) => { mode = value; }],
      useRef: () => ({ current: dialog }),
      useEffect: (callback) => { effect = callback; },
    },
    "next/link": { default: Link },
    "@/components/login-form": { LoginForm },
    "@/components/registration-form": { RegistrationForm },
    "@/components/forgot-password-form": { ForgotPasswordForm },
  };
  const filename = fileURLToPath(new URL("../app/page.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded, loaded.exports
  );
  return {
    render() { const tree = loaded.exports.default(); effect(); return tree; },
    dialog, Link, LoginForm, RegistrationForm, ForgotPasswordForm,
  };
}

test("landing links open the corresponding modal and keep modified-click navigation", () => {
  for (const [path, formName] of [["/login", "LoginForm"], ["/register", "RegistrationForm"]]) {
    const harness = homeHarness();
    const links = findAll(harness.render(), (node) => node.type === harness.Link && node.props.href === path);
    assert.equal(links.length, 2);
    if (path === "/register") assert.equal(links[0].props.children, "Register");
    for (const link of links) {
      let prevented = false;
      link.props.onClick({ button: 0, ctrlKey: true, preventDefault() { prevented = true; } });
      assert.equal(prevented, false);
      link.props.onClick({ button: 0, preventDefault() { prevented = true; } });
      assert.equal(prevented, true);
      const tree = harness.render();
      assert.equal(harness.dialog.open, true);
      assert.equal(findAll(tree, (node) => node.type === harness[formName]).length, 1);
      findAll(tree, (node) => node.type === "dialog")[0].props.onClose();
      harness.render();
      assert.equal(harness.dialog.open, false);
    }
  }
});

test("modal switches forms and can close from the backdrop or close button", () => {
  const harness = homeHarness();
  const link = findAll(harness.render(), (node) => node.type === harness.Link && node.props.href === "/login")[0];
  link.props.onClick({ button: 0, preventDefault() {} });
  let tree = harness.render();
  const login = findAll(tree, (node) => node.type === harness.LoginForm)[0];
  login.props.onRegister();
  tree = harness.render();
  assert.equal(findAll(tree, (node) => node.type === harness.RegistrationForm)[0].props.embedded, true);
  findAll(tree, (node) => node.type === harness.RegistrationForm)[0].props.onSignIn();
  tree = harness.render();
  findAll(tree, (node) => node.type === harness.LoginForm)[0].props.onForgotPassword();
  tree = harness.render();
  assert.equal(harness.dialog.open, true);
  assert.equal(findAll(tree, (node) => node.type === "dialog")[0].props["aria-labelledby"], "forgot-password-title");
  findAll(tree, (node) => node.type === harness.ForgotPasswordForm)[0].props.onSignIn();
  tree = harness.render();
  assert.equal(findAll(tree, (node) => node.type === harness.LoginForm).length, 1);
  const modal = findAll(tree, (node) => node.type === "dialog")[0];
  modal.props.onClick({ target: {}, currentTarget: harness.dialog });
  assert.equal(harness.dialog.open, true);
  modal.props.onClick({ target: harness.dialog, currentTarget: harness.dialog });
  assert.equal(harness.dialog.open, false);
  modal.props.onClose();
  tree = harness.render();
  assert.equal(findAll(tree, (node) => node.type === harness.LoginForm).length, 0);

  link.props.onClick({ button: 0, preventDefault() {} });
  tree = harness.render();
  findAll(tree, (node) => node.type === "button" && node.props["aria-label"] === "Close")[0].props.onClick();
  assert.equal(harness.dialog.open, false);

  findAll(tree, (node) => node.type === "dialog")[0].props.onClose();
  harness.render();
  link.props.onClick({ button: 0, preventDefault() {} });
  tree = harness.render();
  let prevented = false;
  findAll(tree, (node) => node.type === "dialog")[0].props.onKeyDown({
    key: "Escape", currentTarget: harness.dialog, preventDefault() { prevented = true; },
  });
  assert.equal(prevented, true);
  assert.equal(harness.dialog.open, false);
});

test("recovery navigation switches the modal while standalone pages retain their links", () => {
  const Link = () => null;
  const imports = {
    react: { useState: (initial) => [initial, () => {}] },
    "next/link": { default: Link },
    "next/navigation": {
      useRouter: () => ({}),
      useSearchParams: () => new URLSearchParams(),
    },
    "@/lib/password-reset-errors.mjs": {},
    "@/lib/supabase": {},
  };
  function loadComponent(file, name) {
    const filename = fileURLToPath(new URL(`../components/${file}`, import.meta.url));
    const js = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      fileName: filename,
    }).outputText;
    const loaded = { exports: {} };
    new Function("require", "module", "exports", js)(
      (moduleName) => Object.hasOwn(imports, moduleName) ? imports[moduleName] : require(moduleName),
      loaded, loaded.exports
    );
    return loaded.exports[name];
  }
  const LoginForm = loadComponent("login-form.tsx", "LoginForm");
  const ForgotPasswordForm = loadComponent("forgot-password-form.tsx", "ForgotPasswordForm");
  assert.equal(findAll(LoginForm({}), (node) => node.type === Link && node.props.href === "/forgot-password").length, 1);
  assert.equal(findAll(ForgotPasswordForm({}), (node) => node.type === Link && node.props.href === "/login").length, 1);

  let destination = "";
  const login = LoginForm({ onForgotPassword: () => { destination = "forgot"; } });
  findAll(login, (node) => node.type === "button" && node.props.children === "Forgot Password?")[0].props.onClick();
  assert.equal(destination, "forgot");
  const forgot = ForgotPasswordForm({ onSignIn: () => { destination = "login"; } });
  findAll(forgot, (node) => node.type === "button" && node.props.children === "Sign in")[0].props.onClick();
  assert.equal(destination, "login");
});
