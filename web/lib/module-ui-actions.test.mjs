import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const React = require("react");
const root = new URL("../", import.meta.url);

function renderComponent(relativePath, exportName, props, stateOverrides = {}) {
  const filename = fileURLToPath(new URL(relativePath, root));
  const source = readFileSync(filename, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  let stateIndex = 0;
  const imports = {
    react: {
      ...React,
      useEffect() {},
      useState(initialValue) {
        const index = stateIndex++;
        return [
          Object.hasOwn(stateOverrides, index)
            ? stateOverrides[index]
            : initialValue,
          () => {},
        ];
      },
    },
    "@/lib/customer-list": {
      filterCustomers: (rows) => rows,
      getCustomerStatusCounts: () => ({ active: 0, inactive: 0, all: 0 }),
    },
    "@/lib/product-list": {
      filterProducts: (rows) => rows,
      formatProductPrice: (value) => String(value ?? "—"),
      getProductColumns: () => [
        { key: "product_id", label: "Product Code" },
        { key: "product_name", label: "Description" },
        { key: "unit", label: "Unit" },
        { key: "status", label: "Status" },
        { key: "stamp", label: "Stamp" },
      ],
      getProductStatusCounts: () => ({ active: 0, inactive: 0, all: 0 }),
      PRODUCT_UNITS: [],
    },
    "@/components/price-history": { PriceHistory: () => null },
  };
  const loaded = { exports: {} };
  new Function(
    "require",
    "module",
    "exports",
    js
  )(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return renderToStaticMarkup(
    React.createElement(loaded.exports[exportName], props)
  );
}

const adminActions = {
  role: "Admin",
  canAddCustomer: true,
  canEditCustomer: true,
  canDeleteCustomer: true,
  canRestoreCustomer: true,
  canAddProduct: true,
  canEditProduct: true,
  canDeleteProduct: true,
  canRestoreProduct: true,
  canAddPrice: true,
  canEditPrice: true,
  canDeletePrice: true,
  canRestorePrice: true,
  canAddDepartment: true,
  canEditDepartment: true,
  canDeleteDepartment: true,
  canRestoreDepartment: true,
  canAddJob: true,
  canEditJob: true,
  canDeleteJob: true,
  canRestoreJob: true,
};

test("inactive Customer, Product, Department, Job, and Price History rows expose Restore only", () => {
  const customerHtml = renderComponent(
    "components/customer-list.tsx",
    "CustomerList",
    adminActions,
    {
      0: [{
        customer_id: "C-001",
        customer_name: "Customer",
        customer_address: null,
        terms: null,
        status: "Inactive",
        is_deleted: true,
        stamp: "DELETED admin",
      }],
      1: "all",
      2: false,
    }
  );
  assert.match(customerHtml, />Restore</);
  assert.doesNotMatch(customerHtml, />Edit</);
  assert.doesNotMatch(customerHtml, />Delete</);

  const productHtml = renderComponent(
    "components/product-list.tsx",
    "ProductList",
    adminActions,
    {
      0: [{
        product_id: "P-001",
        product_name: "Product",
        unit: "ea",
        unit_price: null,
        status: "Inactive",
        stamp: "DELETED admin",
      }],
      1: "all",
      3: false,
    }
  );
  assert.match(productHtml, />Restore</);
  assert.doesNotMatch(productHtml, />Prices</);
  assert.doesNotMatch(productHtml, />Edit</);
  assert.doesNotMatch(productHtml, />Delete</);

  const departmentHtml = renderComponent(
    "components/department-list.tsx",
    "DepartmentList",
    adminActions,
    {
      0: [{
        department_code: "D01",
        department_name: "Department",
        is_deleted: true,
        stamp: "DELETED admin",
      }],
      4: false,
    }
  );
  assert.match(departmentHtml, />Restore</);
  assert.doesNotMatch(departmentHtml, />Edit</);
  assert.doesNotMatch(departmentHtml, />Delete</);

  const jobHtml = renderComponent(
    "components/job-list.tsx",
    "JobList",
    adminActions,
    {
      0: [{
        job_code: "J-001",
        description: "Job",
        status: "Inactive",
        stamp: "DELETED admin",
        is_deleted: true,
      }],
      4: false,
    }
  );
  assert.match(jobHtml, />Restore</);
  assert.doesNotMatch(jobHtml, />Edit</);
  assert.doesNotMatch(jobHtml, />Delete</);

  const priceHtml = renderComponent(
    "components/price-history.tsx",
    "PriceHistory",
    {
      product: { product_id: "P-001" },
      canAddPrice: true,
      canEditPrice: true,
      canDeletePrice: true,
      canRestorePrice: true,
      onClose() {},
      onChanged() {},
    },
    {
      0: "all",
      1: [{
        effdate: "2026-01-01",
        unitprice: "1.00",
        is_deleted: true,
        stamp: "DELETED admin",
      }],
      2: false,
    }
  );
  assert.match(priceHtml, />Restore</);
  assert.doesNotMatch(priceHtml, />Edit</);
  assert.doesNotMatch(priceHtml, />Delete</);
});

test("active records retain existing authorized Edit and Delete actions", () => {
  const customerHtml = renderComponent(
    "components/customer-list.tsx",
    "CustomerList",
    adminActions,
    {
      0: [{
        customer_id: "C-001",
        customer_name: "Customer",
        customer_address: null,
        terms: null,
        status: "Active",
        is_deleted: false,
        stamp: "CREATED admin",
      }],
      1: "active",
      2: false,
    }
  );
  assert.match(customerHtml, />Edit</);
  assert.match(customerHtml, />Delete</);
  assert.doesNotMatch(customerHtml, />Restore</);

  const productHtml = renderComponent(
    "components/product-list.tsx",
    "ProductList",
    adminActions,
    {
      0: [{
        product_id: "P-001",
        product_name: "Product",
        unit: "ea",
        unit_price: "1.00",
        status: "Active",
        stamp: "CREATED admin",
      }],
      1: "active",
      3: false,
    }
  );
  assert.match(productHtml, />Prices</);
  assert.match(productHtml, />Edit</);
  assert.match(productHtml, />Delete</);
  assert.doesNotMatch(productHtml, />Restore</);

  const departmentHtml = renderComponent(
    "components/department-list.tsx",
    "DepartmentList",
    adminActions,
    {
      0: [{
        department_code: "D01",
        department_name: "Department",
        is_deleted: false,
        stamp: "CREATED admin",
      }],
      4: false,
    }
  );
  assert.match(departmentHtml, />Edit</);
  assert.match(departmentHtml, />Delete</);
  assert.doesNotMatch(departmentHtml, />Restore</);

  const jobHtml = renderComponent(
    "components/job-list.tsx",
    "JobList",
    adminActions,
    {
      0: [{
        job_code: "J-001",
        description: "Job",
        status: "Active",
        stamp: "CREATED admin",
        is_deleted: false,
      }],
      4: false,
    }
  );
  assert.match(jobHtml, />Edit</);
  assert.match(jobHtml, />Delete</);
  assert.doesNotMatch(jobHtml, />Restore</);

  const priceHtml = renderComponent(
    "components/price-history.tsx",
    "PriceHistory",
    {
      product: { product_id: "P-001" },
      canAddPrice: true,
      canEditPrice: true,
      canDeletePrice: true,
      canRestorePrice: true,
      onClose() {},
      onChanged() {},
    },
    {
      0: "active",
      1: [{
        effdate: "2026-01-01",
        unitprice: "1.00",
        is_deleted: false,
        stamp: "CREATED admin",
      }],
      2: false,
    }
  );
  assert.match(priceHtml, />Edit</);
  assert.match(priceHtml, />Delete</);
  assert.doesNotMatch(priceHtml, />Restore</);
});

test("module forms omit field helper copy while retaining labels and errors", () => {
  const customerHtml = renderComponent(
    "components/customer-list.tsx",
    "CustomerList",
    adminActions,
    {
      0: [],
      5: { mode: "create", customer_id: "", customer_name: "", customer_address: "", terms: "" },
    }
  );
  assert.match(customerHtml, /Customer ID/);
  assert.match(customerHtml, /Customer name/);
  assert.doesNotMatch(customerHtml, /Up to 5 characters|Up to 100 characters|Use an allowed payment term|Up to 200 characters/);

  const productHtml = renderComponent(
    "components/product-list.tsx",
    "ProductList",
    adminActions,
    {
      0: [],
      5: { mode: "create", product_code: "", description: "", unit: "" },
    }
  );
  assert.match(productHtml, /Product Code/);
  assert.match(productHtml, /Description/);
  assert.doesNotMatch(productHtml, /Up to 6 characters|Up to 30 characters|Select an allowed database unit/);

  const jobHtml = renderComponent(
    "components/job-list.tsx",
    "JobList",
    adminActions,
    {
      0: [],
      6: { mode: "create", job_code: "", job_description: "" },
    }
  );
  assert.match(jobHtml, /Job Code/);
  assert.match(jobHtml, /Job Description/);
  assert.doesNotMatch(jobHtml, /Required\. Up to 5 characters|Optional\. Up to 20 characters/);
});

test("row-action colors remain stable and actions have no hover transition", () => {
  const css = readFileSync(
    new URL("../app/globals.css", import.meta.url),
    "utf8"
  );
  assert.match(css, /\.um-action-block\s*\{[^}]*background:\s*var\(--danger\)/s);
  assert.match(css, /\.um-action-restore\s*\{[^}]*background:\s*#17613a/s);
  assert.match(css, /\.um-action\s*\{[^}]*transition:\s*none/s);
  assert.doesNotMatch(css, /\.um-action(?:-edit|-block|-restore)?\s*:\s*hover/);
});
