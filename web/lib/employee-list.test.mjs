import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { NextResponse } from "next/server.js";
import { renderToStaticMarkup } from "react-dom/server";

const require = createRequire(import.meta.url);
const React = require("react");
const root = new URL("../", import.meta.url);

function loadModule(relativePath, imports) {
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
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

const employeeRows = [
  {
    empno: "E-001",
    firstname: "Anna",
    lastname: "Lee",
    gender: "F",
    birthdate: "1990-05-12",
    hiredate: "2020-03-01",
    sepdate: null,
    status: "Active",
    is_deleted: false,
    stamp: "CREATED admin 2020-03-01 9:00 AM",
  },
  {
    empno: "E-002",
    firstname: "Michael",
    lastname: "Stone",
    gender: "M",
    birthdate: "1988-11-03",
    hiredate: "2019-07-15",
    sepdate: "2025-12-31",
    status: "Inactive",
    is_deleted: true,
    stamp: "DELETED admin 2025-12-31 3:00 PM",
  },
  {
    empno: "E-003",
    firstname: "Annette",
    lastname: "Stone",
    gender: "F",
    birthdate: "1992-04-15",
    hiredate: "2021-02-15",
    sepdate: "2022-02-14",
    status: "Active",
    is_deleted: false,
    stamp: "EDITED admin 2025-06-01 10:00 AM",
  },
];

function createRoute(role = "Admin", authorized = true) {
  const queryCalls = [];
  const imports = {
    "next/server": { NextResponse },
    "@/lib/require-right": {
      requireHRModuleAccess: async () => authorized
        ? {
            status: "ok",
            role,
            admin: {
              from(table) {
                assert.equal(table, "employee");
                const query = {
                  columns: "",
                  filters: [],
                  search: null,
                  orFilter: null,
                  select(columns) {
                    this.columns = columns;
                    queryCalls.push({ type: "select", columns });
                    return this;
                  },
                  eq(column, value) {
                    this.filters.push([column, value]);
                    return this;
                  },
                  ilike(column, pattern) {
                    this.search = [column, pattern];
                    return this;
                  },
                  or(expression) {
                    this.orFilter = expression;
                    return this;
                  },
                  order(column, options) {
                    queryCalls.push({
                      type: "query",
                      columns: this.columns,
                      filters: [...this.filters],
                      search: this.search,
                      orFilter: this.orFilter,
                      order: [column, options],
                    });
                    return Promise.resolve(this.result());
                  },
                  result() {
                    const rows = employeeRows
                      .filter((row) =>
                        this.filters.every(([column, value]) => row[column] === value)
                      )
                      .filter((row) =>
                        !this.orFilter ||
                        row.status === "Inactive" ||
                        row.is_deleted === true
                      )
                      .filter((row) => {
                        if (!this.search) return true;
                        const [column, pattern] = this.search;
                        const term = pattern.slice(1, -1)
                          .replace(/\\([\\%_])/g, "$1")
                          .toLowerCase();
                        return String(row[column] ?? "").toLowerCase().includes(term);
                      })
                      .sort((left, right) =>
                        left.empno.localeCompare(right.empno)
                      )
                      .map((row) => Object.fromEntries(
                        this.columns.split(",").map((column) => {
                          const name = column.trim();
                          return [name, row[name]];
                        })
                      ));
                    return { data: rows, error: null };
                  },
                  then(resolve, reject) {
                    return Promise.resolve(this.result()).then(resolve, reject);
                  },
                };
                return query;
              },
            },
          }
        : { status: "forbidden" },
    },
  };
  return {
    route: loadModule("app/api/employees/route.ts", imports),
    queryCalls,
  };
}

function renderEmployeeList(role, stateOverrides = {}) {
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
  };
  const { EmployeeList } = loadModule(
    "components/employee-list.tsx",
    imports
  );
  return renderToStaticMarkup(
    React.createElement(EmployeeList, { role })
  );
}

function employeePayload(row) {
  return {
    employee_number: row.empno,
    first_name: row.firstname,
    last_name: row.lastname,
    gender: row.gender,
    birthdate: row.birthdate,
    hire_date: row.hiredate,
    sep_date: row.sepdate ?? "",
    status: row.status,
    stamp: row.stamp,
  };
}

test("Employee API searches employee number, first name, and last name with status filters", async () => {
  const { route } = createRoute();
  const byNumber = await route.GET(
    new Request("http://localhost/api/employees?deletion=all&search=E-002")
  );
  assert.equal(byNumber.status, 200);
  assert.deepEqual((await byNumber.json()).employees, [
    employeePayload(employeeRows[1]),
  ]);

  const byFirstName = await route.GET(
    new Request("http://localhost/api/employees?deletion=active&search=Anna")
  );
  assert.equal(byFirstName.status, 200);
  assert.deepEqual((await byFirstName.json()).employees, [
    employeePayload(employeeRows[0]),
  ]);

  const activeWithSeparationDate = await route.GET(
    new Request("http://localhost/api/employees?deletion=active&search=E-003")
  );
  const activeWithSeparationDateResult = await activeWithSeparationDate.json();
  assert.equal(activeWithSeparationDate.status, 200);
  assert.equal(
    activeWithSeparationDateResult.employees[0].sep_date,
    "2022-02-14"
  );
  assert.equal(
    activeWithSeparationDateResult.employees[0].status,
    "Active"
  );

  const byLastName = await route.GET(
    new Request("http://localhost/api/employees?deletion=inactive&search=Stone")
  );
  const lastNameResult = await byLastName.json();
  assert.equal(byLastName.status, 200);
  assert.deepEqual(lastNameResult.employees, [
    employeePayload(employeeRows[1]),
  ]);
  assert.deepEqual(lastNameResult.counts, { active: 2, inactive: 1, all: 3 });

  const combinedFilter = await route.GET(
    new Request("http://localhost/api/employees?deletion=active&search=E-002")
  );
  assert.deepEqual((await combinedFilter.json()).employees, []);
});

test("Employee API restricts Users to active rows and omits administrative fields", async () => {
  const { route, queryCalls } = createRoute("User");
  const response = await route.GET(
    new Request("http://localhost/api/employees?search=Stone")
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.employees.map((employee) => employee.employee_number), [
    "E-003",
  ]);
  assert.equal("counts" in result, false);
  assert.equal("status" in result.employees[0], false);
  assert.equal("stamp" in result.employees[0], false);
  assert.ok(queryCalls.some((call) =>
    call.type === "select" &&
    call.columns === "empno,lastname,firstname,gender,birthdate,hiredate,sepdate"
  ));
});

test("Users cannot request inactive or all Employee rows, even through the API", async () => {
  const { route, queryCalls } = createRoute("User");
  for (const deletion of ["inactive", "all"]) {
    const response = await route.GET(
      new Request(`http://localhost/api/employees?deletion=${deletion}`)
    );
    assert.equal(response.status, 403);
  }
  assert.equal(queryCalls.length, 0);

  const denied = createRoute("User", false);
  const noModuleAccess = await denied.route.GET(
    new Request("http://localhost/api/employees")
  );
  assert.equal(noModuleAccess.status, 403);
  assert.equal(denied.queryCalls.length, 0);
});

test("Employee list presents only role-appropriate columns and filters", () => {
  const activeEmployee = {
    ...employeePayload(employeeRows[0]),
  };
  const inactiveEmployee = {
    ...employeePayload(employeeRows[1]),
  };
  const state = {
    0: [activeEmployee, inactiveEmployee],
    1: { active: 2, inactive: 1, all: 3 },
    2: "all",
    4: false,
  };

  const userHtml = renderEmployeeList("User", {
    ...state,
    0: [activeEmployee],
    2: "active",
  });
  assert.match(userHtml, /Emp No/);
  assert.match(userHtml, /Last Name/);
  assert.match(userHtml, /First Name/);
  assert.match(userHtml, /Gender/);
  assert.match(userHtml, /Birth Date/);
  assert.match(userHtml, /Hire Date/);
  assert.match(userHtml, /Sep Date/);
  assert.match(
    userHtml,
    /Emp No[\s\S]*Last Name[\s\S]*First Name[\s\S]*Gender[\s\S]*Birth Date[\s\S]*Hire Date[\s\S]*Sep Date[\s\S]*Actions/
  );
  assert.doesNotMatch(userHtml, />Status</);
  assert.doesNotMatch(userHtml, />Stamp</);
  assert.doesNotMatch(userHtml, /Filter employees by status|Inactive \(\d+\)|All \(\d+\)/);
  assert.match(userHtml, /Search employees by employee number, first name, or last name/);
  assert.doesNotMatch(userHtml, />Edit</);
  assert.doesNotMatch(userHtml, />Delete</);
  assert.doesNotMatch(userHtml, />Restore</);

  const adminHtml = renderEmployeeList("Admin", state);
  assert.match(adminHtml, /All \(3\)/);
  assert.match(adminHtml, /Active \(2\)/);
  assert.match(adminHtml, /Inactive \(1\)/);
  assert.ok(
    adminHtml.indexOf("Active (2)") < adminHtml.indexOf("Inactive (1)") &&
      adminHtml.indexOf("Inactive (1)") < adminHtml.indexOf("All (3)")
  );
  assert.match(adminHtml, />Status</);
  assert.match(adminHtml, />Stamp</);
  assert.match(adminHtml, /2025-12-31/);
  assert.match(adminHtml, /DELETED admin 2025-12-31 3:00 PM/);

  const superadminHtml = renderEmployeeList("Superadmin", state);
  assert.match(superadminHtml, /Filter employees by status/);
  assert.match(superadminHtml, />Status</);
  assert.match(superadminHtml, />Stamp</);
});

test("Employee list renders loading, empty, and error states", () => {
  assert.match(
    renderEmployeeList("User", { 4: true }),
    /Loading employees/
  );
  assert.match(
    renderEmployeeList("User", { 4: false }),
    /There are no employees to display/
  );
  const errorHtml = renderEmployeeList("User", {
    4: false,
    5: "Unable to load employees.",
  });
  assert.match(errorHtml, /Unable to load employees/);
  assert.match(errorHtml, /Employee list unavailable/);
});
