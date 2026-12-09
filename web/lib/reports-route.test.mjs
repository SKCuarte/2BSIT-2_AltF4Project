import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { NextResponse } from "next/server.js";
import * as reportData from "./reports-data.mjs";
import { REPORTS } from "./dashboard-policy.mjs";

const require = createRequire(import.meta.url);

function createQuery(table, tables, calls) {
  const query = {
    table,
    columns: "",
    filters: [],
    orders: [],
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
          return row[column] <= value;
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
