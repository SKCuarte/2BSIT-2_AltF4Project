import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ReactDOMServer = require("react-dom/server");

function loadTypeScript(filePath, imports) {
  const source = readFileSync(filePath, "utf8");
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filePath,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", javascript)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

function createFormComponent(states) {
  let stateIndex = 0;
  const component = loadTypeScript(
    fileURLToPath(new URL("../components/sales-header-form.tsx", import.meta.url)),
    {
      react: {
        useEffect() {},
        useState(initialValue) {
          const index = stateIndex++;
          if (states[index] === undefined) states[index] = initialValue;
          return [states[index], (value) => {
            states[index] = typeof value === "function" ? value(states[index]) : value;
          }];
        },
      },
      "react/jsx-runtime": require("react/jsx-runtime"),
      "next/navigation": { useRouter: () => ({ push() {} }) },
      "@/lib/product-list": { getManilaBusinessDate: () => "2026-12-09" },
    },
    true
  );

  return (props) => {
    stateIndex = 0;
    return component.SalesHeaderForm(props);
  };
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

const options = {
  customers: [{ customer_id: "C-002", customer_name: "Globex Industries" }],
  employees: [{ employee_id: "E-003", employee_name: "Sam Lee" }],
};

test("New Sale is a separate page form with generated number and valid dropdowns", () => {
  const states = [options, "2026-12-09", "", "", false, false, true, ""];
  const render = createFormComponent(states);
  const tree = render({ mode: "new" });
  const html = ReactDOMServer.renderToStaticMarkup(tree);

  assert.match(html, /New Sale/);
  assert.match(html, /C-002 — Globex Industries/);
  assert.match(html, /E-003 — Sam Lee/);
  assert.match(html, /Auto-generated on save/);
  const transactionNo = findElement(
    tree,
    (node) => node.type === "input" && node.props["aria-label"] === "Transaction No."
  );
  assert.equal(transactionNo.props.readOnly, true);

  const fields = ["Transaction No.", "Sales Date", "Customer", "Employee (Salesperson)"];
  const positions = fields.map((field) => html.indexOf(`<span>${field}</span>`));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));

  const saveButton = findElement(
    tree,
    (node) => node.type === "button" && node.props.type === "submit"
  );
  assert.ok(saveButton);
  assert.equal(saveButton.props.disabled, false);
});

test("Edit Sale form loads the transaction number and header values", () => {
  const states = [options, "2026-12-09", "C-002", "E-003", false, false, true, ""];
  const render = createFormComponent(states);
  const tree = render({ mode: "edit", transno: "TR000125" });
  const html = ReactDOMServer.renderToStaticMarkup(tree);

  assert.match(html, /Edit Sale TR000125/);
  assert.match(html, /TR000125/);
  assert.match(html, /Globex Industries/);
  assert.match(html, /Sam Lee/);
  const transactionNo = findElement(
    tree,
    (node) => node.type === "input" && node.props["aria-label"] === "Transaction No."
  );
  assert.equal(transactionNo.props.value, "TR000125");
  assert.equal(transactionNo.props.readOnly, true);
});
