import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const require = createRequire(import.meta.url);
const filename = fileURLToPath(
  new URL("../components/password-visibility-toggle.tsx", import.meta.url)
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
new Function("require", "module", "exports", js)(
  (name) => name === "react/jsx-runtime"
    ? { jsx: (type, props) => ({ type, props }), jsxs: (type, props) => ({ type, props }) }
    : require(name),
  loaded,
  loaded.exports
);

test("password visibility button has accessible labels and never submits", () => {
  let toggles = 0;
  const baseProps = {
    inputId: "password",
    onToggle: () => { toggles += 1; },
  };

  const hidden = loaded.exports.PasswordVisibilityToggle({
    ...baseProps,
    visible: false,
  });
  assert.equal(hidden.type, "button");
  assert.equal(hidden.props.type, "button");
  assert.equal(hidden.props["aria-label"], "Show password");
  assert.equal(hidden.props["aria-controls"], "password");
  hidden.props.onClick();
  assert.equal(toggles, 1);

  const visible = loaded.exports.PasswordVisibilityToggle({
    ...baseProps,
    visible: true,
  });
  assert.equal(visible.props["aria-label"], "Hide password");
  visible.props.onClick();
  assert.equal(toggles, 2);
});
