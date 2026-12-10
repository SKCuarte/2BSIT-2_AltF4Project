import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");
const ReactDOMServer = require("react-dom/server");

const balanceResponse = {
  transactions: [
    {
      trans_no: "TR000001",
      sales_date: "2026-03-01",
      customer_id: "CU00001",
      status: "Active",
      is_deleted: false,
      sale_total: "20.00",
      total_active_payments: "25.00",
      outstanding_balance: "-5.00",
      unresolved_price_line_count: 0,
      active_payment_count: 1,
      inactive_payment_count: 0,
      unresolved_active_payment_count: 0,
    },
    {
      trans_no: "TR000002",
      sales_date: "2026-03-02",
      customer_id: "CU00002",
      status: "Active",
      is_deleted: false,
      sale_total: null,
      total_active_payments: "0.00",
      outstanding_balance: null,
      unresolved_price_line_count: 1,
      active_payment_count: 0,
      inactive_payment_count: 0,
      unresolved_active_payment_count: 0,
    },
  ],
  customers: [
    {
      customer_id: "CU00001",
      customer_name: "Example Customer",
      status: "Active",
      is_deleted: false,
      active_sale_count: 1,
      outstanding_balance: "-5.00",
      unresolved_sale_count: 0,
    },
    {
      customer_id: "CU00002",
      customer_name: "Price Missing Customer",
      status: "Active",
      is_deleted: false,
      active_sale_count: 1,
      outstanding_balance: null,
      unresolved_sale_count: 1,
    },
  ],
};

function renderBalances() {
  const state = [balanceResponse, false, ""];
  let stateIndex = 0;
  const hooks = {
    useState(initialValue) {
      const index = stateIndex++;
      return [
        state[index] === undefined ? initialValue : state[index],
        (value) => {
          state[index] =
            typeof value === "function" ? value(state[index]) : value;
        },
      ];
    },
    useEffect() {},
  };
  const sourcePath = fileURLToPath(
    new URL("../components/sales-balances.tsx", import.meta.url)
  );
  const javascript = ts.transpileModule(readFileSync(sourcePath, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: sourcePath,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", javascript)(
    (name) => {
      if (name === "react") return hooks;
      if (name === "@/lib/product-list") {
        return {
          formatProductPrice: (value) =>
            value === null ? "—" : `$${Number(value).toFixed(2)}`,
        };
      }
      return require(name);
    },
    loaded,
    loaded.exports
  );
  stateIndex = 0;
  return ReactDOMServer.renderToStaticMarkup(loaded.exports.SalesBalances());
}

test("Sales Balances renders transaction and customer aggregates without hiding negative or unresolved amounts", () => {
  const html = renderBalances();

  assert.match(html, /Balances per Transaction/);
  assert.match(html, /Balances per Customer/);
  assert.match(html, /TR000001/);
  assert.match(html, /\$-5\.00/);
  assert.match(html, /Missing historical price/);
  assert.match(html, /1 unresolved sale\(s\)/);
});
