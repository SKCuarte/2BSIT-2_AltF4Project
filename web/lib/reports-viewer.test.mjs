import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import { createElement, isValidElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as reportData from "./reports-data.mjs";

const require = createRequire(import.meta.url);
const ts = require("typescript");

function loadReportViewer(states, onEffect = () => {}, onState = () => {}) {
  let stateIndex = 0;
  const filename = fileURLToPath(
    new URL("../components/report-viewer.tsx", import.meta.url)
  );
  const source = readFileSync(filename, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => {
      if (name === "react") {
        return {
          useEffect: onEffect,
          useState: () => {
            const index = stateIndex++;
            return [states[index], (value) => onState(index, value)];
          },
        };
      }
      if (name === "@/lib/reports-data.mjs") return reportData;
      if (name === "@/lib/product-list") {
        return {
          formatProductPrice: (value) => value === null ? "—" : `$${value}`,
        };
      }
      return require(name);
    },
    loaded,
    loaded.exports
  );
  return loaded.exports.ReportViewer;
}

function renderReport(report, data, filters = null, loading = false, error = "") {
  const states = [
    "",
    data,
    loading,
    error,
    filters?.from ?? "",
    filters?.to ?? "",
    String(filters?.topN ?? 10),
  ];
  const ReportViewer = loadReportViewer(states);
  return renderToStaticMarkup(
    createElement(ReportViewer, { report })
  );
}

function tableHeadings(markup) {
  return [...markup.matchAll(/<th(?:\s[^>]*)?>(.*?)<\/th>/g)]
    .map((match) => match[1]);
}

function findElements(node, predicate, matches = []) {
  if (Array.isArray(node)) {
    for (const child of node) findElements(child, predicate, matches);
    return matches;
  }
  if (!isValidElement(node)) return matches;
  if (predicate(node)) matches.push(node);
  if (typeof node.type === "function") {
    findElements(node.type(node.props), predicate, matches);
    return matches;
  }
  findElements(node.props.children, predicate, matches);
  return matches;
}

test("Top report viewer renders the required columns, filters, and print range", () => {
  const fixtures = {
    "top-customers": {
      customers: [{
        rank: 1,
        cust_no: "C01",
        customer_name: "Customer One",
        total_sales: "12.50",
      }],
    },
    "top-products": {
      top_products: [{
        rank: 1,
        prod_code: "P01",
        description: "Product One",
        qty_sold: "2.00",
        sales_amount: "12.50",
      }],
    },
    "top-sales": {
      top_sales: [{
        rank: 1,
        trans_no: "T01",
        date: "2025-01-01",
        customer: "Customer One",
        employee: null,
        total: "12.50",
      }],
    },
  };
  const expectedRows = {
    "top-customers": ["C01", "Customer One", "12.50"],
    "top-products": ["P01", "Product One", "2.00", "12.50"],
    "top-sales": ["T01", "Customer One", "01/01/2025", "12.50"],
  };
  for (const [report, data] of Object.entries(fixtures)) {
    const markup = renderReport(report, data, {
      from: "2025-01-01",
      to: "2025-01-31",
      topN: 10,
    });
    assert.deepEqual(tableHeadings(markup), reportData.TOP_REPORT_COLUMNS[report]);
    assert.match(markup, /From 01\/01\/2025 to 01\/31\/2025 \| Top 10/);
    assert.match(markup, /From date/);
    assert.match(markup, /To date/);
    assert.match(markup, />Top N</);
    assert.doesNotMatch(markup, /Run Report|Generate Report/);
    assert.match(markup, /Save as PDF/);
    for (const value of expectedRows[report]) {
      assert.ok(markup.includes(value), `${report} table should render ${value}`);
    }
  }
});

test("Top report viewer exposes loading/errors and both print actions", () => {
  assert.match(renderReport("top-customers", null, null, true), /Loading report/);
  assert.match(
    renderReport("top-customers", null, null, false, "Report unavailable"),
    /role="alert"[^>]*>Report unavailable/
  );

  const ReportViewer = loadReportViewer(["", null, true, "", "", "", "10"]);
  const buttons = findElements(
    ReportViewer({ report: "top-sales" }),
    (element) => element.type === "button"
  );
  assert.deepEqual(buttons.map((button) => button.props.children), [
    "Print",
    "Save as PDF",
  ]);
  const previousWindow = globalThis.window;
  let printCalls = 0;
  globalThis.window = { print: () => { printCalls += 1; } };
  try {
    for (const button of buttons) button.props.onClick();
  } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
  assert.equal(printCalls, 2);
});

test("Top reports fetch on open and refetch automatically for optional filters", async () => {
  const filters = [
    { from: "", to: "", topN: "10", query: "topN=10" },
    {
      from: "2025-01-01",
      to: "2025-01-31",
      topN: "10",
      query: "from=2025-01-01&to=2025-01-31&topN=10",
    },
    { from: "2025-01-01", to: "", topN: "5", query: "from=2025-01-01&topN=5" },
    { from: "", to: "2025-01-31", topN: "3", query: "to=2025-01-31&topN=3" },
    { from: "", to: "", topN: "2", query: "topN=2" },
  ];
  const emptyBodies = {
    "top-customers": { customers: [] },
    "top-products": { top_products: [] },
    "top-sales": { top_sales: [] },
  };

  for (const report of Object.keys(emptyBodies)) {
    for (const filter of filters) {
      const states = [
        "",
        null,
        true,
        "",
        filter.from,
        filter.to,
        filter.topN,
      ];
      let effect;
      let dependencies;
      let resolveData;
      const loadedData = new Promise((resolve) => {
        resolveData = resolve;
      });
      const requests = [];
      const previousFetch = globalThis.fetch;
      globalThis.fetch = async (url, options) => {
        requests.push({ url, options });
        return {
          ok: true,
          json: async () => emptyBodies[report],
        };
      };

      try {
        const ReportViewer = loadReportViewer(
          states,
          (callback, deps) => {
            effect = callback;
            dependencies = deps;
          },
          (index, value) => {
            if (index === 1 && value) resolveData(value);
          }
        );
        ReportViewer({ report });
        const cleanup = effect();
        await loadedData;
        cleanup();

        assert.deepEqual(
          requests.map((request) => request.url),
          [`/api/reports/${report}?${filter.query}`]
        );
        assert.ok(dependencies.includes(filter.from));
        assert.ok(dependencies.includes(filter.to));
        assert.ok(dependencies.includes(filter.topN));
        assert.equal(requests[0].options.cache, "no-store");
      } finally {
        globalThis.fetch = previousFetch;
      }
    }
  }
});

test("Top report viewer keeps each table visible with an empty state", () => {
  const emptyResults = {
    "top-customers": { customers: [] },
    "top-products": { top_products: [] },
    "top-sales": { top_sales: [] },
  };
  for (const [report, data] of Object.entries(emptyResults)) {
    const markup = renderReport(
      report,
      data,
      { from: "2025-01-01", to: "2025-01-31", topN: 10 }
    );
    assert.match(markup, /No records found\./);
    assert.deepEqual(tableHeadings(markup), reportData.TOP_REPORT_COLUMNS[report]);
  }
});

test("Task 4 Product Master List rendering remains intact", () => {
  const markup = renderReport("product-master-list", {
    products: [{
      product_id: "P01",
      description: "Existing Product",
      unit: "pc",
      current_price: "10.00",
    }],
  });
  assert.match(markup, /Product Master List/);
  assert.deepEqual(tableHeadings(markup), [
    "Prod Code",
    "Description",
    "Unit",
    "Current Price",
  ]);
  assert.match(markup, /Existing Product/);
});
