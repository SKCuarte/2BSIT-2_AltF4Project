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

function homeHarness(initialAuthMode = null, props = {}) {
  let effect;
  const navigation = [];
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
      useRef: () => ({ current: dialog }),
      useEffect: (callback) => { effect = callback; },
    },
    "next/link": { default: Link },
    "next/navigation": { useRouter: () => ({ push: (path) => navigation.push(path) }) },
    "@/components/login-form": { LoginForm },
    "@/components/registration-form": { RegistrationForm },
    "@/components/forgot-password-form": { ForgotPasswordForm },
  };
  const filename = fileURLToPath(new URL("../components/landing-page.tsx", import.meta.url));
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
    render(mode = initialAuthMode) { const tree = loaded.exports.LandingPage({ initialAuthMode: mode, ...props }); effect(); return tree; },
    dialog, navigation, Link, LoginForm, RegistrationForm, ForgotPasswordForm,
  };
}

test("standalone login opens over the landing page backdrop", () => {
  const harness = homeHarness("login");
  const tree = harness.render();

  assert.equal(harness.dialog.open, true);
  assert.equal(findAll(tree, (node) => node.type === "main" && node.props.className === "home-page").length, 1);
  assert.equal(findAll(tree, (node) => node.type === harness.LoginForm).length, 1);
});

test("standalone registration opens over the landing page backdrop", () => {
  const harness = homeHarness("register");
  const tree = harness.render();

  assert.equal(harness.dialog.open, true);
  assert.equal(findAll(tree, (node) => node.type === "main" && node.props.className === "home-page").length, 1);
  assert.equal(findAll(tree, (node) => node.type === harness.RegistrationForm).length, 1);
  assert.equal(findAll(tree, (node) => node.type === harness.RegistrationForm)[0].props.embedded, true);
});

test("route changes, including back and forward, update the displayed modal", () => {
  const harness = homeHarness();
  for (const [mode, form] of [
    [null, null],
    ["login", "LoginForm"],
    ["register", "RegistrationForm"],
    ["login", "LoginForm"],
    [null, null],
    ["login", "LoginForm"],
    ["register", "RegistrationForm"],
  ]) {
    const tree = harness.render(mode);
    assert.equal(harness.dialog.open, mode !== null);
    assert.equal(findAll(tree, (node) => node.type === harness.LoginForm).length, form === "LoginForm" ? 1 : 0);
    assert.equal(findAll(tree, (node) => node.type === harness.RegistrationForm).length, form === "RegistrationForm" ? 1 : 0);
  }
  assert.deepEqual(harness.navigation, []);
});

test("auth pages render the landing page with the matching initial mode", () => {
  for (const [route, mode] of [["register", "register"], ["login", "login"], ["forgot-password", "forgot"]]) {
    const filename = fileURLToPath(new URL(`../app/${route}/page.tsx`, import.meta.url));
    const js = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      fileName: filename,
    }).outputText;
    const LandingPage = () => null;
    const loaded = { exports: {} };
    new Function("require", "module", "exports", js)(
      (name) => name === "@/components/landing-page" ? { LandingPage } : require(name),
      loaded, loaded.exports
    );
    const element = loaded.exports.default();
    assert.equal(element.type, LandingPage);
    assert.equal(element.props.initialAuthMode, mode);
  }
});

test("password pages render their cards in a locked modal over the landing page", () => {
  for (const route of ["set-password", "reset-password"]) {
    const filename = fileURLToPath(new URL(`../app/${route}/page.tsx`, import.meta.url));
    const js = ts.transpileModule(readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      fileName: filename,
    }).outputText;
    const LandingPage = () => null;
    const Form = () => null;
    const Link = () => null;
    const loaded = { exports: {} };
    new Function("require", "module", "exports", js)(
      (name) => name === "@/components/landing-page"
        ? { LandingPage }
        : name === "next/link"
          ? { default: Link }
          : name.startsWith("@/components/") ? { SetPasswordForm: Form, ResetPasswordForm: Form } : require(name),
      loaded, loaded.exports
    );
    const element = loaded.exports.default();
    assert.equal(element.type, LandingPage, route);
    assert.equal(element.props.lockedLabelledBy, `${route}-title`);
    const content = element.props.lockedContent;
    const card = findAll(content, (node) => node.type === "section")[0];
    assert.equal(card.props.className, "registration-card");
    assert.equal(findAll(card, (node) => node.type === Form).length, 1);
    const closeLinks = findAll(content, (node) => node.type === Link);
    assert.equal(closeLinks.length, route === "reset-password" ? 1 : 0, route);
    if (route === "reset-password") {
      assert.equal(closeLinks[0].props.href, "/login");
      assert.equal(closeLinks[0].props["aria-label"], "Close reset password");
      assert.equal(closeLinks[0].props.className, "home-auth-close");
    }
  }
});

test("locked password card opens over the landing page and cannot be dismissed", () => {
  const Card = () => null;
  const lockedContent = { type: Card, props: {} };
  const harness = homeHarness(null, { lockedContent, lockedLabelledBy: "set-password-title" });
  const tree = harness.render();

  assert.equal(harness.dialog.open, true);
  assert.equal(findAll(tree, (node) => node.type === "main" && node.props.className === "home-page").length, 1);
  const dialog = findAll(tree, (node) => node.type === "dialog")[0];
  assert.equal(dialog.props["aria-labelledby"], "set-password-title");
  assert.equal(findAll(tree, (node) => node.type === Card).length, 1);
  assert.equal(findAll(tree, (node) => node.props?.className === "home-auth-close").length, 0);
  assert.equal(findAll(tree, (node) => node.type === harness.LoginForm).length, 0);

  let closed = false;
  const target = { close() { closed = true; } };
  dialog.props.onClick({ target, currentTarget: target });
  dialog.props.onCancel({ preventDefault() {} });
  assert.equal(closed, false);
  assert.deepEqual(harness.navigation, []);
});

test("landing links navigate to the matching routes without intercepting clicks", () => {
  const harness = homeHarness();
  const tree = harness.render();
  for (const path of ["/login", "/register"]) {
    const links = findAll(tree, (node) => node.type === harness.Link && node.props.href === path);
    assert.equal(links.length, 2);
    assert.ok(links.every((link) => !link.props.onClick));
  }
  assert.equal(harness.dialog.open, false);
});

test("modal transitions and close actions navigate to their matching routes", () => {
  const harness = homeHarness("login");
  let tree = harness.render();
  const login = findAll(tree, (node) => node.type === harness.LoginForm)[0];
  login.props.onRegister();
  login.props.onForgotPassword();
  assert.deepEqual(harness.navigation, ["/register", "/forgot-password"]);

  const registration = homeHarness("register");
  tree = registration.render();
  findAll(tree, (node) => node.type === registration.RegistrationForm)[0].props.onSignIn();
  assert.deepEqual(registration.navigation, ["/login"]);

  const forgot = homeHarness("forgot");
  tree = forgot.render();
  assert.equal(findAll(tree, (node) => node.type === "dialog")[0].props["aria-labelledby"], "forgot-password-title");
  findAll(tree, (node) => node.type === forgot.ForgotPasswordForm)[0].props.onSignIn();
  assert.deepEqual(forgot.navigation, ["/login"]);

  tree = harness.render();
  const modal = findAll(tree, (node) => node.type === "dialog")[0];
  modal.props.onClick({ target: {}, currentTarget: harness.dialog });
  assert.deepEqual(harness.navigation, ["/register", "/forgot-password"]);
  modal.props.onClick({ target: harness.dialog, currentTarget: harness.dialog });
  findAll(tree, (node) => node.type === "button" && node.props["aria-label"] === "Close")[0].props.onClick();
  let prevented = false;
  modal.props.onCancel({ preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.deepEqual(harness.navigation, ["/register", "/forgot-password", "/", "/", "/"]);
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
    "@/lib/google-auth": { startGoogleAuth: async () => {} },
    "@/components/google-brand-mark": { GoogleBrandMark: () => null },
    "@/components/password-visibility-toggle": { PasswordVisibilityToggle: () => null },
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

test("forgot password requests a recovery email with the callback and clear success guidance", async () => {
  const states = [];
  let hookIndex = 0;
  let recoveryRequest;
  const imports = {
    react: {
      useState(initial) {
        const index = hookIndex++;
        if (!(index in states)) states[index] = initial;
        return [states[index], (value) => { states[index] = value; }];
      },
    },
    "next/link": { default: () => null },
    "@/lib/password-reset-errors.mjs": { getPasswordResetRequestErrorMessage: () => "Request failed" },
    "@/lib/supabase": {
      getSupabaseClient: () => ({
        auth: {
          resetPasswordForEmail: async (email, options) => {
            recoveryRequest = { email, options };
            return { error: null };
          },
        },
      }),
    },
  };
  const filename = fileURLToPath(new URL("../components/forgot-password-form.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", "window", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded, loaded.exports, { location: { origin: "https://app.example" } }
  );
  const render = () => {
    hookIndex = 0;
    return loaded.exports.ForgotPasswordForm({});
  };
  const form = findAll(render(), (node) => node.type === "form")[0];
  findAll(form, (node) => node.props?.name === "email")[0].props.onChange({
    target: { value: "ada@example.com" },
  });
  const updatedForm = findAll(render(), (node) => node.type === "form")[0];
  await updatedForm.props.onSubmit({ preventDefault() {} });
  const html = JSON.stringify(render());

  assert.deepEqual(recoveryRequest, {
    email: "ada@example.com",
    options: { redirectTo: "https://app.example/auth/recovery-callback" },
  });
  assert.match(html, /Reset password email/);
  assert.match(html, /Reset password link/);
});
