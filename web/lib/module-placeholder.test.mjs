import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import * as dashboardPolicy from "./dashboard-policy.mjs";

const require = createRequire(import.meta.url);
const React = require("react");

function loadModuleOverview() {
  const moduleUrl = new URL("../components/module-overview.tsx", import.meta.url);
  const source = require("node:fs").readFileSync(moduleUrl, "utf8");
  const ts = require("typescript");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: moduleUrl.pathname,
  }).outputText;
  const imports = {
    "next/link": {
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
  };
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports.ModuleOverview;
}

function renderModulePage(access, slug = "sales") {
  const imports = {
    "next/link": {
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
    "next/navigation": {
      notFound() {
        throw new Error("NOT_FOUND");
      },
      redirect(path) {
        throw new Error(`REDIRECT:${path}`);
      },
    },
    "next/server": { connection: async () => {} },
    "@/components/dashboard-sidebar": {
      DashboardSidebar: () => React.createElement("aside", null, "Dashboard navigation"),
    },
    "@/components/customer-list": {
      CustomerList: ({ role }) => React.createElement("section", null, `Customer list for ${role}`),
    },
    "@/components/product-list": {
      ProductList: ({ role }) => React.createElement("section", null, `Product list for ${role}`),
    },
    "@/components/sales-list": {
      SalesList: ({ canAddSale }) =>
        React.createElement(
          "section",
          {
            "data-sales-can-add": String(canAddSale),
          },
          "Sales list"
        ),
    },
    "@/components/department-list": {
      DepartmentList: ({
        role,
        canAddDepartment,
        canEditDepartment,
        canDeleteDepartment,
        canRestoreDepartment,
      }) => React.createElement(
        "section",
        {
          "data-role": role,
          "data-add": String(canAddDepartment),
          "data-edit": String(canEditDepartment),
          "data-delete": String(canDeleteDepartment),
          "data-restore": String(canRestoreDepartment),
        },
        `Department list for ${role}`
      ),
    },
    "@/components/employee-list": {
      EmployeeList: ({ role }) =>
        React.createElement("section", { "data-employee-role": role }, `Employee list for ${role}`),
    },
    "@/components/job-list": {
      JobList: ({
        role,
        canAddJob,
        canEditJob,
        canDeleteJob,
        canRestoreJob,
      }) =>
        React.createElement(
          "section",
          {
            "data-role": role,
            "data-can-add": String(canAddJob),
            "data-can-edit": String(canEditJob),
            "data-can-delete": String(canDeleteJob),
            "data-can-restore": String(canRestoreJob),
          },
          "Job list"
        ),
    },
    "@/components/job-history-list": {
      JobHistoryList: ({
        role,
        canViewJobHistory,
        canAddJobHistory,
        canEditJobHistory,
        canDeleteJobHistory,
        canRestoreJobHistory,
      }) =>
        React.createElement(
          "section",
          {
            "data-role": role,
            "data-view": String(canViewJobHistory),
            "data-add": String(canAddJobHistory),
            "data-edit": String(canEditJobHistory),
            "data-delete": String(canDeleteJobHistory),
            "data-restore": String(canRestoreJobHistory),
          },
          "Job History list"
        ),
    },
    "@/components/module-overview": {
      ModuleOverview: ({ title, titleId, items }) =>
        React.createElement(
          "section",
          { "data-overview-title": title, "aria-labelledby": titleId },
          React.createElement("h2", { id: titleId }, title),
          ...items.map((item) =>
            React.createElement("a", { href: item.href, key: item.href }, item.label)
          )
        ),
    },
    "@/lib/dashboard-policy.mjs": dashboardPolicy,
    "@/lib/require-right": { getDashboardAccess: async () => access },
  };
  const loaded = { exports: {} };
  const moduleUrl = new URL("../app/dashboard/[module]/page.tsx", import.meta.url);
  const source = require("node:fs").readFileSync(moduleUrl, "utf8");
  const ts = require("typescript");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: moduleUrl.pathname,
  }).outputText;
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports.default({ params: Promise.resolve({ module: slug }) });
}

test("module overview renders accessible links in the shared card grid", () => {
  const ModuleOverview = loadModuleOverview();
  const html = require("react-dom/server").renderToStaticMarkup(
    React.createElement(ModuleOverview, {
      title: "Human Resources",
      titleId: "human-resources-overview-title",
      items: [
        { href: "/dashboard/employees", label: "Employees" },
        { href: "/dashboard/jobs", label: "Jobs" },
      ],
    })
  );

  assert.match(html, /class="module-overview" aria-labelledby="human-resources-overview-title"/);
  assert.match(html, /class="module-overview-grid"/);
  assert.match(html, /href="\/dashboard\/employees" class="module-overview-card">Employees<\/a>/);
  assert.match(html, /href="\/dashboard\/jobs" class="module-overview-card">Jobs<\/a>/);
});

test("Sales module hides the New Sale action without an assigned Add Sale right", async () => {
  const page = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue: [
      { id: "1", module: "SALES", action: "DELETE_SALE_DETAIL", label: "Delete Sale Detail" },
      { id: "2", module: "SALES", action: "VIEW_SALE_DETAIL", label: "View Sale Details" },
      { id: "3", module: "SALES", action: "ADD_SALE", label: "Add Sale" },
    ],
    grants: [
      { id: "1", module: "SALES", action: "DELETE_SALE_DETAIL", label: "Delete Sale Detail" },
      { id: "2", module: "SALES", action: "VIEW_SALE_DETAIL", label: "View Sale Details" },
    ],
  });
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /Sales list/);
  assert.match(html, /data-sales-can-add="false"/);
  assert.doesNotMatch(html, /module operations and reports are not implemented yet/i);
});

test("module placeholder redirects users with no assignment for that module", async () => {
  await assert.rejects(
    () => renderModulePage({
      status: "ok",
      role: "User",
      catalogue: [
        { id: "1", module: "CUSTOMER", action: "ADD", label: "Add Customer" },
      ],
      grants: [],
    }),
    /REDIRECT:\/no-access/
  );
});

test("Sales module preserves implicit Admin Add Sale access", async () => {
  const page = await renderModulePage({
    status: "ok",
    role: "Admin",
    catalogue: [
      { id: "1", module: "SALES", action: "ADD_SALE", label: "Add Sale" },
      { id: "2", module: "SALES", action: "DELETE_SALE", label: "Delete Sale" },
    ],
    grants: [],
  });
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /data-sales-can-add="true"/);
});

test("assigned Add Sale right enables the New Sale action", async () => {
  const addSale = {
    id: "1",
    module: "SALES",
    action: "ADD_SALE",
    label: "Add Sale",
  };
  const page = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue: [addSale],
    grants: [addSale],
  });
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /Sales list/);
  assert.match(html, /data-sales-can-add="true"/);
});

test("Product module renders the Product list for an assigned user", async () => {
  const page = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue: [
      { id: "1", module: "PRODUCT", action: "EDIT", label: "Edit Product" },
    ],
    grants: [
      { id: "1", module: "PRODUCT", action: "EDIT", label: "Edit Product" },
    ],
  }, "products");
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /Product list for User/);
  assert.doesNotMatch(html, /Module operations and reports are not implemented yet\./);
});

test("Department module-only access is view-only and each action grant stays independent", async () => {
  const catalogue = [
    { id: "1", module: "DEPARTMENT", action: "ADD_DEPARTMENT", label: "Add Department" },
    { id: "2", module: "DEPARTMENT", action: "EDIT_DEPARTMENT", label: "Edit Department" },
    { id: "3", module: "DEPARTMENT", action: "DELETE_DEPARTMENT", label: "Delete Department" },
  ];
  const moduleOnlyPage = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue,
    grants: [],
    moduleGrants: ["DEPARTMENT"],
  }, "departments");
  const moduleOnlyHtml = require("react-dom/server").renderToStaticMarkup(moduleOnlyPage);
  assert.match(moduleOnlyHtml, /Department list for User/);
  assert.match(moduleOnlyHtml, /data-add="false"/);
  assert.match(moduleOnlyHtml, /data-edit="false"/);
  assert.match(moduleOnlyHtml, /data-delete="false"/);
  assert.match(moduleOnlyHtml, /data-restore="false"/);

  const editOnlyPage = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue,
    grants: [catalogue[1]],
  }, "departments");
  const editOnlyHtml = require("react-dom/server").renderToStaticMarkup(editOnlyPage);
  assert.match(editOnlyHtml, /data-add="false"/);
  assert.match(editOnlyHtml, /data-edit="true"/);
  assert.match(editOnlyHtml, /data-delete="false"/);
});

test("Employee list and Jobs implementation require HR module access", async () => {
  const catalogue = [
    { id: "job", module: "HR", action: "ADD_JOB", label: "Add Job" },
    { id: "employee", module: "HR", action: "ADD_EMPLOYEE", label: "Add Employee" },
    { id: "department", module: "DEPARTMENT", action: "ADD_DEPARTMENT", label: "Add Department" },
  ];

  const employeePage = await renderModulePage({
    status: "ok",
    role: "User",
    authUserId: "auth-user",
    catalogue,
    grants: [],
    moduleGrants: ["HR"],
  }, "employees");
  const employeeHtml = require("react-dom/server").renderToStaticMarkup(employeePage);
  assert.match(employeeHtml, /Employee list for User/);
  assert.doesNotMatch(employeeHtml, /Employees functionality is not implemented yet\./);

  const jobsPage = await renderModulePage({
    status: "ok",
    role: "User",
    authUserId: "auth-user",
    catalogue,
    grants: [],
    moduleGrants: ["HR"],
  }, "jobs");
  const jobsHtml = require("react-dom/server").renderToStaticMarkup(jobsPage);
  assert.match(jobsHtml, /<section[^>]*data-role="User"/);
  assert.match(jobsHtml, /data-can-add="false"/);
  assert.match(jobsHtml, /data-can-edit="false"/);
  assert.match(jobsHtml, /data-can-delete="false"/);
  assert.match(jobsHtml, /data-can-restore="false"/);
});

test("HR and Department module access cannot authorize each other’s submodules", async () => {
  const catalogue = [
    { id: "job", module: "HR", action: "ADD_JOB", label: "Add Job" },
    { id: "department", module: "DEPARTMENT", action: "ADD_DEPARTMENT", label: "Add Department" },
  ];

  await assert.rejects(
    () => renderModulePage({
      status: "ok",
      role: "User",
      catalogue,
      grants: [],
      moduleGrants: ["DEPARTMENT"],
    }, "employees"),
    /REDIRECT:\/no-access/
  );
  await assert.rejects(
    () => renderModulePage({
      status: "ok",
      role: "User",
      catalogue,
      grants: [],
      moduleGrants: ["HR"],
    }, "departments"),
    /REDIRECT:\/no-access/
  );
});

test("Human Resources overview links only to accessible sections without redirecting", async () => {
  const catalogue = [
    { id: "job", module: "HR", action: "ADD_JOB", label: "Add Job" },
    { id: "department", module: "DEPARTMENT", action: "ADD_DEPARTMENT", label: "Add Department" },
  ];
  const page = await renderModulePage({
    status: "ok",
    role: "User",
    authUserId: "auth-user",
    catalogue,
    grants: [],
    moduleGrants: ["HR"],
  }, "human-resources");

  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /data-overview-title="Human Resources"/);
  assert.match(html, /href="\/dashboard\/employees">Employees<\/a>/);
  assert.match(html, /href="\/dashboard\/jobs">Jobs<\/a>/);
  assert.doesNotMatch(html, /href="\/dashboard\/departments"/);
  assert.doesNotMatch(html, /Opening Human Resources/);
});

test("Human Resources overview includes Departments only with department access", async () => {
  const page = await renderModulePage({
    status: "ok",
    role: "User",
    catalogue: [
      { id: "job", module: "HR", action: "ADD_JOB", label: "Add Job" },
      { id: "department", module: "DEPARTMENT", action: "ADD_DEPARTMENT", label: "Add Department" },
    ],
    grants: [],
    moduleGrants: ["HR", "DEPARTMENT"],
  }, "human-resources");
  const html = require("react-dom/server").renderToStaticMarkup(page);

  assert.match(html, /href="\/dashboard\/departments">Departments<\/a>/);
});

test("Department-only access cannot enter the Human Resources parent", async () => {
  await assert.rejects(
    () => renderModulePage({
      status: "ok",
      role: "User",
      catalogue: [
        { id: "department", module: "DEPARTMENT", action: "ADD_DEPARTMENT", label: "Add Department" },
      ],
      grants: [],
      moduleGrants: ["DEPARTMENT"],
    }, "human-resources"),
    /REDIRECT:\/no-access/
  );
});

test("Human Resources parent is denied when none of its submodules are accessible", async () => {
  await assert.rejects(
    () => renderModulePage({
      status: "ok",
      role: "User",
      catalogue: [
        { id: "customer", module: "CUSTOMER", action: "ADD", label: "Add Customer" },
      ],
      grants: [],
      moduleGrants: [],
    }, "human-resources"),
    /REDIRECT:\/no-access/
  );
});

test("unauthenticated module access redirects to sign in", async () => {
  await assert.rejects(
    () => renderModulePage({ status: "unauthenticated" }),
    /REDIRECT:\/login/
  );
});
