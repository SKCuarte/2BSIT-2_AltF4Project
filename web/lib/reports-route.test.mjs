import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextResponse } from "next/server.js";
import * as reportData from "./reports-data.mjs";
import {
  canAccessReport,
  getDashboardSidebarAccess,
  REPORTS,
} from "./dashboard-policy.mjs";

const require = createRequire(import.meta.url);

function loadTypeScript(filePath, imports = {}, jsx = false) {
  const source = readFileSync(filePath, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      ...(jsx ? { jsx: ts.JsxEmit.ReactJSX } : {}),
    },
    fileName: filePath,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

const salesListHelpers = loadTypeScript(
  fileURLToPath(new URL("./sales-list.ts", import.meta.url))
);
const salesDetailHelpers = loadTypeScript(
  fileURLToPath(new URL("./sales-details.ts", import.meta.url))
);
const topReportDataHelpers = loadTypeScript(
  fileURLToPath(new URL("./reports-top-data.ts", import.meta.url)),
  {
    "server-only": {},
    "@/lib/sales-list": salesListHelpers,
    "@/lib/sales-details": salesDetailHelpers,
  }
);

function loadReportPage(access) {
  const filename = fileURLToPath(
    new URL("../app/dashboard/reports/[report]/page.tsx", import.meta.url)
  );
  return loadTypeScript(
    filename,
    {
      "next/server": { connection: async () => {} },
      "next/navigation": {
        notFound: () => { throw new Error("not-found"); },
        redirect: (path) => { throw new Error(`redirect:${path}`); },
      },
      "@/components/dashboard-sidebar": { DashboardSidebar: () => null },
      "@/components/report-viewer": { ReportViewer: () => null },
      "@/lib/dashboard-policy.mjs": {
        canAccessReport,
        getDashboardSidebarAccess,
        REPORTS,
      },
      "@/lib/require-right": { getDashboardAccess: async () => access },
    },
    true
  ).default;
}

function renderReportViewer(report, data, filters) {
  const states = [
    "",
    data,
    false,
    "",
    filters.from,
    filters.to,
    String(filters.topN),
    filters,
    "",
  ];
  let stateIndex = 0;
  const filename = fileURLToPath(
    new URL("../components/report-viewer.tsx", import.meta.url)
  );
  const component = loadTypeScript(
    filename,
    {
      react: {
        useEffect: () => {},
        useState: () => [states[stateIndex++], () => {}],
      },
      "@/lib/reports-data.mjs": reportData,
      "@/lib/product-list": {
        formatProductPrice: (value) => value === null ? "—" : `$${value}`,
      },
    },
    true
  );
  return renderToStaticMarkup(
    createElement(component.ReportViewer, { report })
  );
}

function createQuery(table, tables, calls) {
  const query = {
    table,
    columns: "",
    filters: [],
    orders: [],
    rangeStart: 0,
    rangeEnd: Number.POSITIVE_INFINITY,
    select(columns) {
      this.columns = columns;
      return this;
    },
    eq(column, value) {
      this.filters.push(["eq", column, value]);
      return this;
    },
    is(column, value) {
      this.filters.push(["is", column, value]);
      return this;
    },
    in(column, values) {
      this.filters.push(["in", column, values]);
      return this;
    },
    lte(column, value) {
      this.filters.push(["lte", column, value]);
      return this;
    },
    gte(column, value) {
      this.filters.push(["gte", column, value]);
      return this;
    },
    range(start, end) {
      this.rangeStart = start;
      this.rangeEnd = end;
      return this;
    },
    order(column, options) {
      this.orders.push([column, options]);
      return this;
    },
    then(resolve, reject) {
      calls.push(this);
      let rows = [...(tables[table] ?? [])].filter((row) =>
        this.filters.every(([operator, column, value]) => {
          if (operator === "eq") return row[column] === value;
          if (operator === "is") return row[column] === value;
          if (operator === "in") return value.includes(row[column]);
          if (operator === "lte") return row[column] <= value;
          if (operator === "gte") return row[column] >= value;
          return false;
        })
      );
      for (const [column, options] of [...this.orders].reverse()) {
        rows.sort((left, right) => {
          const result = String(left[column] ?? "").localeCompare(
            String(right[column] ?? "")
          );
          return options.ascending ? result : -result;
        });
      }
      rows = rows.slice(this.rangeStart, this.rangeEnd + 1);
      return Promise.resolve({ data: rows, error: null }).then(resolve, reject);
    },
  };
  return query;
}

function loadReportRoute({ authorization, tables = {} }) {
  const calls = [];
  const authorizedReports = [];
  const admin = {
    from: (table) => createQuery(table, tables, calls),
  };
  const authorizedAccess = { ...authorization, admin };
  const imports = {
    "next/server": { NextResponse },
    "@/lib/require-right": {
      requireReportAccess: async (slug) => {
        authorizedReports.push(slug);
        return authorizedAccess;
      },
    },
    "@/lib/product-list": {
      getManilaBusinessDate: () => "2026-12-10",
    },
    "@/lib/reports-data.mjs": reportData,
    "@/lib/dashboard-policy.mjs": { REPORTS },
    "@/lib/reports-top-data": topReportDataHelpers,
  };
  const filename = fileURLToPath(
    new URL("../app/api/reports/[report]/route.ts", import.meta.url)
  );
  const source = readFileSync(filename, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  const route = loaded.exports;
  return {
    calls,
    authorizedReports,
    GET: (slug, search = "") =>
      route.GET(
        new Request(`http://localhost/api/reports/${slug}${search}`),
        { params: Promise.resolve({ report: slug }) }
      ),
    authorization: authorizedAccess,
  };
}

const topReportTables = {
  sales_active: [
    { transno: "T001", salesdate: "2025-01-01", custno: "C01", empno: "E01" },
    { transno: "T002", salesdate: "2025-01-31", custno: "C02", empno: "E02" },
    { transno: "T003", salesdate: "2025-02-01", custno: "C01", empno: null },
    { transno: "T004", salesdate: "2025-01-05", custno: "C01", empno: null },
    { transno: "T000", salesdate: "2024-12-31", custno: "C01", empno: null },
    { transno: "T005", salesdate: "2025-02-02", custno: "C01", empno: null },
  ],
  sales: [
    { transno: "DELETED", salesdate: "2025-01-10", custno: "C01", empno: null, is_deleted: true },
  ],
  salesdetail_active: [
    { transno: "T001", prodcode: "P01", quantity: "2.00" },
    { transno: "T002", prodcode: "P01", quantity: "1.00" },
    { transno: "T002", prodcode: "P02", quantity: "10.00" },
    { transno: "T003", prodcode: "P01", quantity: "1.00" },
    { transno: "T003", prodcode: "P02", quantity: "2.00" },
  ],
  salesdetail: [
    { transno: "T001", prodcode: "P02", quantity: "99.00", is_deleted: true },
  ],
  pricehist_active: [
    { prodcode: "P01", effdate: "2024-12-01", unitprice: "10.00" },
    { prodcode: "P01", effdate: "2025-01-15", unitprice: "12.50" },
    { prodcode: "P01", effdate: "2025-02-01", unitprice: "20.00" },
    { prodcode: "P02", effdate: "2024-12-01", unitprice: "1.00" },
    { prodcode: "P02", effdate: "2025-02-02", unitprice: "50.00" },
  ],
  customer: [
    { custno: "C01", custname: "Active Customer", is_deleted: false },
    { custno: "C02", custname: "Historical Deleted Customer", is_deleted: true },
  ],
  employee: [
    { empno: "E01", firstname: "Ann", lastname: "One" },
    { empno: "E02", firstname: "Ben", lastname: "Two" },
  ],
  product: [
    { prodcode: "P01", description: "Current Product", is_deleted: false },
    { prodcode: "P02", description: "Historical Deleted Product", is_deleted: true },
  ],
};

const topReportQuery = "?from=2025-01-01&to=2025-02-01&topN=10";

test("Top Customers aggregates inclusive-date transaction totals with historical prices", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "User" },
    tables: topReportTables,
  });
  const response = await route.GET("top-customers", topReportQuery);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.customers, [
    { rank: 1, cust_no: "C01", customer_name: "Active Customer", total_sales: "42.00" },
    { rank: 2, cust_no: "C02", customer_name: "Historical Deleted Customer", total_sales: "22.50" },
  ]);
  assert.deepEqual(
    route.calls[0].filters,
    [["gte", "salesdate", "2025-01-01"], ["lte", "salesdate", "2025-02-01"]]
  );
  assert.deepEqual(route.authorizedReports, ["top-customers"]);
  assert.ok(route.calls.some((call) => call.table === "customer"));
  assert.ok(!route.calls.some((call) => call.table === "customer_active"));
});

test("Top Products ranks by historical Sales Amount, retains deleted Products, and sums quantity", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "User" },
    tables: topReportTables,
  });
  const response = await route.GET("top-products", topReportQuery);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.top_products, [
    {
      rank: 1,
      prod_code: "P01",
      description: "Current Product",
      qty_sold: "4.00",
      sales_amount: "52.50",
    },
    {
      rank: 2,
      prod_code: "P02",
      description: "Historical Deleted Product",
      qty_sold: "12.00",
      sales_amount: "12.00",
    },
  ]);
  assert.ok(route.calls.some((call) => call.table === "product"));
  assert.ok(!route.calls.some((call) => call.table === "product_active"));
  assert.ok(route.calls.some((call) =>
    call.table === "pricehist_active" &&
    call.filters.some(([operator, column]) =>
      operator === "lte" && column === "effdate"
    )
  ));
});

test("Top Sales ranks transaction totals and preserves a nullable Employee", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "User" },
    tables: topReportTables,
  });
  const response = await route.GET("top-sales", topReportQuery);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(body.top_sales, [
    { rank: 1, trans_no: "T002", date: "2025-01-31", customer: "Historical Deleted Customer", employee: "Ben Two", total: "22.50" },
    { rank: 2, trans_no: "T003", date: "2025-02-01", customer: "Active Customer", employee: null, total: "22.00" },
    { rank: 3, trans_no: "T001", date: "2025-01-01", customer: "Active Customer", employee: "Ann One", total: "20.00" },
    { rank: 4, trans_no: "T004", date: "2025-01-05", customer: "Active Customer", employee: null, total: "0.00" },
  ]);
  assert.ok(!route.calls.some((call) => call.table === "sales"));
  assert.ok(!route.calls.some((call) => call.table === "salesdetail"));
});

test("Successful top report API responses render their returned rows in each table", async () => {
  const expected = [
    ["top-customers", "customers", ["C01", "Active Customer", "$42.00"]],
    ["top-products", "top_products", ["P01", "Current Product", "4.00", "$52.50"]],
    ["top-sales", "top_sales", ["T002", "Ben Two", "$22.50"]],
  ];

  for (const [report, responseKey, visibleValues] of expected) {
    const route = loadReportRoute({
      authorization: { status: "ok", role: "Admin" },
      tables: topReportTables,
    });
    const response = await route.GET(report, topReportQuery);
    assert.equal(response.status, 200);
    const responseBody = await response.json();
    assert.ok(Array.isArray(responseBody[responseKey]));
    assert.ok(responseBody[responseKey].length > 0);

    const markup = renderReportViewer(report, responseBody, {
      from: "2025-01-01",
      to: "2025-02-01",
      topN: 10,
    });
    const headings = [...markup.matchAll(/<th(?:\s[^>]*)?>(.*?)<\/th>/g)]
      .map((match) => match[1]);
    assert.deepEqual(headings, reportData.TOP_REPORT_COLUMNS[report]);
    for (const value of visibleValues) {
      assert.ok(markup.includes(value), `${report} table should render ${value}`);
    }
  }
});

test("Top report ties use stable secondary keys and Top N limits the results", async () => {
  const tieTables = {
    sales_active: [
      { transno: "T02", salesdate: "2025-01-01", custno: "C02", empno: null },
      { transno: "T01", salesdate: "2025-01-01", custno: "C01", empno: null },
    ],
    salesdetail_active: [
      { transno: "T02", prodcode: "P02", quantity: "1.00" },
      { transno: "T01", prodcode: "P01", quantity: "1.00" },
    ],
    pricehist_active: [
      { prodcode: "P01", effdate: "2024-01-01", unitprice: "10.00" },
      { prodcode: "P02", effdate: "2024-01-01", unitprice: "10.00" },
    ],
    customer: [
      { custno: "C01", custname: "Customer One" },
      { custno: "C02", custname: "Customer Two" },
    ],
    product: [
      { prodcode: "P01", description: "Product One" },
      { prodcode: "P02", description: "Product Two" },
    ],
  };
  const query = "?from=2025-01-01&to=2025-01-01&topN=1";
  const expected = [
    ["top-customers", "customers", "cust_no", "C01"],
    ["top-products", "top_products", "prod_code", "P01"],
    ["top-sales", "top_sales", "trans_no", "T01"],
  ];
  for (const [report, key, sortKey, first] of expected) {
    const route = loadReportRoute({
      authorization: { status: "ok", role: "Admin" },
      tables: tieTables,
    });
    const response = await route.GET(report, query);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body[key].length, 1);
    assert.equal(body[key][0][sortKey], first);
  }
});

test("Top report validation runs before querying the database", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "Admin" },
    tables: topReportTables,
  });

  for (const query of [
    "?from=2025-02-02&to=2025-01-01&topN=1",
    "?from=2025-02-30&to=2025-03-01&topN=1",
    "?from=2025-01-01&to=2025-02-01&topN=0",
    "?from=2025-01-01&to=2025-02-01&topN=101",
    "?from=2025-01-01&from=2025-01-02&to=2025-02-01&topN=1",
  ]) {
    const response = await route.GET("top-products", query);
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, "string");
  }
  assert.deepEqual(route.calls, []);
});

test("Top reports default to all dates and support either inclusive date boundary", async () => {
  const cases = [
    ["", [], 6],
    ["?from=2025-01-31&topN=10", [["gte", "salesdate", "2025-01-31"]], 3],
    ["?to=2025-01-05&topN=10", [["lte", "salesdate", "2025-01-05"]], 3],
    [
      "?from=2025-01-01&to=2025-01-31&topN=10",
      [
        ["gte", "salesdate", "2025-01-01"],
        ["lte", "salesdate", "2025-01-31"],
      ],
      3,
    ],
  ];
  for (const [query, expectedDateFilters, expectedCount] of cases) {
    const route = loadReportRoute({
      authorization: { status: "ok", role: "Admin" },
      tables: topReportTables,
    });
    const response = await route.GET("top-sales", query);
    const body = await response.json();
    const salesQuery = route.calls.find((call) => call.table === "sales_active");

    assert.equal(response.status, 200);
    assert.equal(body.top_sales.length, expectedCount);
    assert.deepEqual(
      salesQuery.filters.filter(([, column]) => column === "salesdate"),
      expectedDateFilters
    );
  }
});

test("Top N defaults to ten and limits results without date filters", async () => {
  const defaultRoute = loadReportRoute({
    authorization: { status: "ok", role: "Admin" },
    tables: topReportTables,
  });
  const defaultResponse = await defaultRoute.GET("top-customers");
  assert.equal((await defaultResponse.json()).customers.length, 2);

  const limitedRoute = loadReportRoute({
    authorization: { status: "ok", role: "Admin" },
    tables: topReportTables,
  });
  const limitedResponse = await limitedRoute.GET("top-sales", "?topN=2");
  assert.equal((await limitedResponse.json()).top_sales.length, 2);
  assert.deepEqual(
    limitedRoute.calls.find((call) => call.table === "sales_active").filters,
    []
  );
});

test("Top reports fail clearly when an active detail has no applicable historical price", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "Superadmin" },
    tables: { ...topReportTables, pricehist_active: [] },
  });
  const response = await route.GET("top-sales", topReportQuery);

  assert.equal(response.status, 422);
  assert.match((await response.json()).error, /historical price/i);
});

test("Top reports return an empty result and deny unauthorized API access", async () => {
  const empty = loadReportRoute({
    authorization: { status: "ok", role: "Admin" },
    tables: { sales_active: [] },
  });
  const emptyResponse = await empty.GET("top-customers", topReportQuery);
  assert.deepEqual(await emptyResponse.json(), { customers: [] });
  assert.equal(emptyResponse.status, 200);

  const denied = loadReportRoute({ authorization: { status: "forbidden" } });
  const deniedResponse = await denied.GET("top-products", topReportQuery);
  assert.equal(deniedResponse.status, 403);
  assert.deepEqual(denied.calls, []);
});

test("Top report pages enforce the matching right directly", async () => {
  const catalogue = REPORTS.map((report) => ({
    id: report.slug,
    module: "REPORTS",
    action: report.action,
  }));
  for (const report of REPORTS.filter((item) =>
    ["top-customers", "top-products", "top-sales"].includes(item.slug)
  )) {
    for (const role of ["Admin", "Superadmin"]) {
      const Page = loadReportPage({
        status: "ok",
        role,
        catalogue,
        grants: [],
        moduleGrants: [],
      });
      await Page({ params: Promise.resolve({ report: report.slug }) });
    }

    const userAccess = {
      status: "ok",
      role: "User",
      catalogue,
      grants: catalogue.filter((right) => right.action === report.action),
      moduleGrants: [],
    };
    const Page = loadReportPage(userAccess);
    await Page({ params: Promise.resolve({ report: report.slug }) });

    const deniedPage = loadReportPage({ ...userAccess, grants: [] });
    await assert.rejects(
      deniedPage({ params: Promise.resolve({ report: report.slug }) }),
      /redirect:\/no-access/
    );
  }
});

test("Product Master List returns all products and latest as-of price without product/status exclusions", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "User" },
    tables: {
      product: [
        {
          prodcode: "P001",
          description: "Active item",
          unit: "pc",
          is_deleted: false,
        },
        {
          prodcode: "P002",
          description: "Inactive item",
          unit: "pcs",
          is_deleted: true,
        },
      ],
      pricehist: [
        { prodcode: "P001", effdate: "2026-12-01", unitprice: "10.00" },
        { prodcode: "P001", effdate: "2026-12-11", unitprice: "30.00" },
        {
          prodcode: "P002",
          effdate: "2026-12-09",
          unitprice: "7.50",
          is_deleted: true,
        },
      ],
    },
  });
  const response = await route.GET("product-master-list");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(
    body.products.map((product) => [
      product.product_id,
      product.current_price,
    ]),
    [["P001", "10.00"], ["P002", "7.50"]]
  );
  assert.deepEqual(route.calls[0].filters, []);
  assert.deepEqual(route.calls[1].filters, [
    ["in", "prodcode", ["P001", "P002"]],
    ["lte", "effdate", "2026-12-10"],
  ]);
});

test("Active Employees exclude separated, inactive, and deleted employees", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "User" },
    tables: {
      employee: [
        {
          empno: "E001",
          lastname: "Santos",
          firstname: "Maria",
          gender: "F",
          birthdate: "1990-01-02",
          hiredate: "2020-03-04",
          sepdate: null,
          status: "Active",
          is_deleted: false,
        },
        {
          empno: "E002",
          lastname: "Separated",
          firstname: "Alex",
          gender: "M",
          birthdate: null,
          hiredate: "2020-01-01",
          sepdate: "2025-01-01",
          status: "Active",
          is_deleted: false,
        },
        {
          empno: "E003",
          lastname: "Inactive",
          firstname: "Casey",
          gender: "F",
          birthdate: null,
          hiredate: "2021-01-01",
          sepdate: null,
          status: "Inactive",
          is_deleted: false,
        },
        {
          empno: "E004",
          lastname: "Deleted",
          firstname: "Sam",
          gender: "M",
          birthdate: null,
          hiredate: "2022-01-01",
          sepdate: null,
          status: "Active",
          is_deleted: true,
        },
      ],
    },
  });
  const response = await route.GET("active-employees");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(
    body.employees.map((employee) => employee.employee_number),
    ["E001"]
  );
  assert.deepEqual(route.calls[0].filters, [
    ["eq", "status", "Active"],
    ["eq", "is_deleted", false],
    ["is", "sepdate", null],
  ]);
});

test("All Employees includes separated and non-separated records with status", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "User" },
    tables: {
      employee: [
        {
          empno: "E001",
          lastname: "Santos",
          firstname: "Maria",
          gender: "F",
          birthdate: null,
          hiredate: "2020-03-04",
          sepdate: null,
          status: "Active",
          is_deleted: false,
        },
        {
          empno: "E002",
          lastname: "Separated",
          firstname: "Alex",
          gender: "M",
          birthdate: null,
          hiredate: "2020-01-01",
          sepdate: "2025-01-01",
          status: "Inactive",
          is_deleted: true,
        },
      ],
    },
  });
  const response = await route.GET("all-employees");
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(
    body.employees.map((employee) => [
      employee.employee_number,
      employee.separation_date,
      employee.status,
    ]),
    [["E001", null, "Active"], ["E002", "2025-01-01", "Inactive"]]
  );
  assert.deepEqual(route.calls[0].filters, []);
});

test("Employee Job History uses the selected employee and effective-date order", async () => {
  const route = loadReportRoute({
    authorization: { status: "ok", role: "Admin" },
    tables: {
      employee: [
        { empno: "E001", firstname: "Maria", lastname: "Santos" },
        { empno: "E002", firstname: "Other", lastname: "Employee" },
      ],
      jobhistory: [
        {
          empno: "E001",
          jobcode: "J001",
          effdate: "2022-01-01",
          salary: "50000.00",
          deptcode: "D001",
          is_deleted: true,
          stamp: "EDITED history",
        },
        {
          empno: "E001",
          jobcode: "J001",
          effdate: "2024-01-01",
          salary: null,
          deptcode: "D001",
          is_deleted: false,
          stamp: "CREATED history",
        },
        {
          empno: "E002",
          jobcode: "J002",
          effdate: "2023-01-01",
          salary: "40000.00",
          deptcode: null,
          is_deleted: false,
          stamp: "CREATED other",
        },
      ],
      job: [{ jobcode: "J001", jobdesc: "Analyst" }],
      department: [{ deptcode: "D001", deptname: "Operations" }],
    },
  });
  const response = await route.GET(
    "employee-job-history",
    "?employee_number=E001"
  );
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.employees[0].label, "E001 — Maria Santos");
  assert.deepEqual(
    body.records.map((record) => [
      record.employee_number,
      record.employee_name,
      record.effective_date,
      record.job_title,
      record.department_name,
      record.status,
    ]),
    [
      ["E001", "Maria Santos", "2022-01-01", "Analyst", "Operations", "Inactive"],
      ["E001", "Maria Santos", "2024-01-01", "Analyst", "Operations", "Active"],
    ]
  );
  assert.deepEqual(route.calls[1].filters, [["eq", "empno", "E001"]]);
});

test("Employee Job History returns an explicit empty result and rejects unauthorized API access", async () => {
  const authorized = loadReportRoute({
    authorization: { status: "ok", role: "Superadmin" },
    tables: {
      employee: [{ empno: "E001", firstname: "Maria", lastname: "Santos" }],
      jobhistory: [],
    },
  });
  const emptyResponse = await authorized.GET(
    "employee-job-history",
    "?employee_number=E001"
  );
  const emptyBody = await emptyResponse.json();
  assert.deepEqual(emptyBody.records, []);

  const denied = loadReportRoute({
    authorization: { status: "forbidden" },
  });
  const deniedResponse = await denied.GET("active-employees");
  assert.equal(deniedResponse.status, 403);
  assert.deepEqual(denied.calls, []);
  assert.deepEqual(denied.authorizedReports, ["active-employees"]);
});
