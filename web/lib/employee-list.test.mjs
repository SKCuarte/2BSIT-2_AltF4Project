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

function createRoute(role = "Admin", authorized = true, dataRows = employeeRows) {
  const queryCalls = [];
  const imports = {
    "next/server": { NextResponse },
    "@/lib/employee-mutation": loadModule("lib/employee-mutation.ts", {}),
    "@/lib/employee-view": loadModule("lib/employee-view.ts", {}),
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
                    const rows = dataRows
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

function createMutationRoute({
  role = "Admin",
  authorized = true,
  authUserId = "employee-actor-id",
  initialRows = [],
  rights = ["ADD_EMPLOYEE", "EDIT_EMPLOYEE", "DELETE_EMPLOYEE"],
  transitionError = null,
  relatedRecords = [],
} = {}) {
  const rows = new Map(initialRows.map((row) => [row.empno, { ...row }]));
  const calls = [];
  const admin = {
    async rpc(name, args) {
      const call = { operation: "rpc", name, args };
      calls.push(call);
      if (name === "manage_employee_transition") {
        if (transitionError) {
          return {
            data: null,
            error: transitionError,
          };
        }
        const current = rows.get(args.p_empno);
        if (!current) return { data: false, error: null };
        if (
          args.p_action === "DELETE" &&
          current.status === "Active" &&
          current.is_deleted === false
        ) {
          rows.set(args.p_empno, {
            ...current,
            status: "Inactive",
            is_deleted: true,
            stamp: "DELETE test",
          });
          return { data: true, error: null };
        }
        if (
          args.p_action === "RESTORE" &&
          current.status === "Inactive" &&
          current.is_deleted === true
        ) {
          rows.set(args.p_empno, {
            ...current,
            status: "Active",
            is_deleted: false,
            stamp: "RESTORE test",
          });
          return { data: true, error: null };
        }
        return { data: false, error: null };
      }
      if (args.p_action === "ADD") {
        if (rows.has(args.p_empno)) {
          return { data: null, error: { code: "23505" } };
        }
        const inserted = {
          empno: args.p_empno,
          firstname: args.p_firstname,
          lastname: args.p_lastname,
          gender: args.p_gender,
          birthdate: args.p_birthdate,
          hiredate: args.p_hiredate,
          sepdate: args.p_sepdate,
          status: "Active",
          is_deleted: false,
          stamp: "ADD test",
        };
        rows.set(inserted.empno, inserted);
        return { data: { ...inserted }, error: null };
      }

      const current = rows.get(args.p_empno);
      if (!current || current.status !== "Active" || current.is_deleted) {
        return { data: null, error: null };
      }
      const updated = {
        ...current,
        firstname: args.p_firstname,
        lastname: args.p_lastname,
        gender: args.p_gender,
        birthdate: args.p_birthdate,
        hiredate: args.p_hiredate,
        sepdate: args.p_sepdate,
        stamp: "EDIT test",
      };
      rows.set(updated.empno, updated);
      return { data: { ...updated }, error: null };
    },
    from(table) {
      assert.equal(table, "employee");
      let operation = "select";
      let payload = null;
      const filters = [];
      const query = {
        select(columns) {
          calls.push({ operation, type: "select", columns });
          return this;
        },
        eq(column, value) {
          filters.push([column, value]);
          return this;
        },
        neq(column, value) {
          filters.push([column, value, "neq"]);
          return this;
        },
        insert(value) {
          operation = "insert";
          payload = value;
          calls.push({ operation, payload });
          return this;
        },
        update(value) {
          operation = "update";
          payload = value;
          calls.push({ operation, payload });
          return this;
        },
        maybeSingle() {
          const matches = [...rows.values()].filter((row) =>
            filters.every(([column, value, comparator]) =>
              comparator === "neq"
                ? row[column] !== value
                : row[column] === value
            )
          );
          if (operation === "select") {
            return Promise.resolve({ data: matches[0] ?? null, error: null });
          }
          if (operation === "insert") {
            if (rows.has(payload.empno)) {
              return Promise.resolve({
                data: null,
                error: { code: "23505" },
              });
            }
            const inserted = {
              ...payload,
              status: "Active",
              is_deleted: false,
              stamp: "ADD test",
            };
            rows.set(inserted.empno, inserted);
            return Promise.resolve({
              data: { empno: inserted.empno },
              error: null,
            });
          }
          const current = matches[0];
          if (!current) {
            return Promise.resolve({ data: null, error: null });
          }
          if (
            payload.empno !== current.empno &&
            rows.has(payload.empno)
          ) {
            return Promise.resolve({
              data: null,
              error: { code: "23505" },
            });
          }
          rows.delete(current.empno);
          const updated = {
            ...current,
            ...payload,
            stamp: "EDIT test",
          };
          rows.set(updated.empno, updated);
          return Promise.resolve({
            data: { empno: updated.empno },
            error: null,
          });
        },
      };
      return query;
    },
  };
  const imports = {
    "next/server": { NextResponse },
    "@/lib/require-right": {
      requireEmployeeRight: async (action) =>
        authorized &&
        (
          role === "Admin" ||
          role === "Superadmin" ||
          rights.includes(action)
        )
        ? { status: "ok", role, admin, authUserId }
        : { status: "forbidden" },
      requireHRModuleAccess: async () => ({ status: "forbidden" }),
    },
    "@/lib/employee-mutation": loadModule("lib/employee-mutation.ts", {}),
    "@/lib/employee-view": loadModule("lib/employee-view.ts", {}),
  };
  return {
    collection: loadModule("app/api/employees/route.ts", imports),
    item: loadModule("app/api/employees/[employeeNumber]/route.ts", imports),
    calls,
    rows,
    relatedRecords,
  };
}

function renderEmployeeList(
  role,
  stateOverrides = {},
  actionProps = {},
  options = {}
) {
  let stateIndex = 0;
  const react = {
    ...React,
    useEffect(effect) {
      if (options.runEffects) effect();
    },
    useState(initialValue) {
      const index = stateIndex++;
      return [
        Object.hasOwn(stateOverrides, index)
          ? stateOverrides[index]
          : initialValue,
        () => {},
      ];
    },
  };
  const jobHistoryList = options.actualJobHistory
    ? loadModule("components/job-history-list.tsx", { react })
    : {
        JobHistoryList: ({ employee }) =>
          React.createElement(
            "section",
            { "data-job-history-employee": employee.employee_number },
            "Job History form"
          ),
      };
  const imports = {
    react,
    "next/link": {
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
    "@/components/job-history-list": jobHistoryList,
  };
  const { EmployeeList } = loadModule(
    "components/employee-list.tsx",
    imports
  );
  return renderToStaticMarkup(
    React.createElement(EmployeeList, {
      role,
      canAddEmployee: false,
      canEditEmployee: false,
      ...actionProps,
    })
  );
}

function createProfileRoute({
  role = "User",
  authorized = true,
  row = employeeRows[0],
} = {}) {
  const queryCalls = [];
  const admin = {
    from(table) {
      assert.equal(table, "employee");
      const filters = [];
      let columns = "";
      return {
        select(value) {
          columns = value;
          return this;
        },
        eq(column, value) {
          filters.push([column, value]);
          return this;
        },
        maybeSingle() {
          queryCalls.push({ columns, filters });
          const matches = row &&
            filters.every(([column, value]) => row[column] === value);
          if (!matches) return Promise.resolve({ data: null, error: null });
          const data = Object.fromEntries(
            columns.split(",").map((column) => [column, row[column]])
          );
          return Promise.resolve({ data, error: null });
        },
      };
    },
  };
  const imports = {
    "next/server": { NextResponse },
    "@/lib/employee-mutation": loadModule("lib/employee-mutation.ts", {}),
    "@/lib/employee-view": loadModule("lib/employee-view.ts", {}),
    "@/lib/require-right": {
      requireEmployeeRight: async () => ({ status: "forbidden" }),
      requireHRModuleAccess: async () => authorized
        ? { status: "ok", role, admin }
        : { status: "forbidden" },
    },
  };
  return {
    route: loadModule(
      "app/api/employees/[employeeNumber]/route.ts",
      imports
    ),
    queryCalls,
  };
}

function renderEmployeeProfile(role, canViewJobHistory, stateOverrides = {}) {
  let stateIndex = 0;
  const react = {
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
  };
  const imports = {
    react,
    "next/link": {
      default: ({ href, children, ...props }) =>
        React.createElement("a", { href, ...props }, children),
    },
    "@/components/job-history-list": {
      JobHistoryList: (props) =>
        React.createElement(
          "section",
          {
            "data-read-only": String(props.readOnly),
            "data-can-add": String(props.canAddJobHistory),
          },
          "Job History Timeline"
        ),
    },
  };
  const { EmployeeProfile } = loadModule(
    "components/employee-profile.tsx",
    imports
  );
  return renderToStaticMarkup(
    React.createElement(EmployeeProfile, {
      employeeNumber: "E-001",
      role,
      canViewJobHistory,
    })
  );
}

function renderJobHistoryList(stateOverrides = {}) {
  let stateIndex = 0;
  const react = {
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
  };
  const { JobHistoryList } = loadModule(
    "components/job-history-list.tsx",
    { react }
  );
  return renderToStaticMarkup(
    React.createElement(JobHistoryList, {
      employee: {
        employee_number: "E-001",
        first_name: "Anna",
        last_name: "Lee",
        status: "Active",
        is_deleted: false,
      },
      role: "Admin",
      canViewJobHistory: true,
      canAddJobHistory: false,
      canEditJobHistory: false,
      canDeleteJobHistory: false,
      canRestoreJobHistory: false,
      readOnly: true,
    })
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
    is_deleted: row.is_deleted,
  };
}

test("Employee Actions opens Job History for the selected employee", () => {
  const employee = {
    employee_number: "E-001",
    first_name: "Anna",
    last_name: "Lee",
    gender: "F",
    birthdate: "1990-05-12",
    hire_date: "2020-03-01",
    sep_date: "",
    status: "Active",
    is_deleted: false,
  };
  const employeeList = renderEmployeeList(
    "Admin",
    { 0: [employee], 4: false, 5: "" },
    { canViewJobHistory: true }
  );
  assert.match(
    employeeList,
    /href="\/dashboard\/employees\/E-001"[^>]*>Profile<\/a>/
  );
  assert.match(employeeList, />History<\/button>/);

  const historyView = renderEmployeeList(
    "Admin",
    { 14: employee },
    { canViewJobHistory: true }
  );
  assert.match(historyView, /Back to Employees/);
  assert.match(historyView, /data-job-history-employee="E-001"/);
  assert.match(historyView, /Job History form/);

  const noHistoryRight = renderEmployeeList(
    "User",
    { 0: [employee], 4: false, 5: "" }
  );
  assert.doesNotMatch(noHistoryRight, />History<\/button>/);

  const addAndEditWithoutView = renderEmployeeList(
    "User",
    { 0: [employee], 4: false, 5: "" },
    { canAddJobHistory: true, canEditJobHistory: true }
  );
  assert.match(addAndEditWithoutView, />History<\/button>/);
});

test("User with Add and Edit but no View sees no existing history or salary", () => {
  const employee = {
    employee_number: "E-001",
    first_name: "Anna",
    last_name: "Lee",
    gender: "F",
    birthdate: "1990-05-12",
    hire_date: "2020-03-01",
    sep_date: "",
    status: "Active",
    is_deleted: false,
  };
  const historyFetches = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("/api/job-history")) historyFetches.push(url);
    return {
      ok: true,
      async json() {
        if (url.startsWith("/api/employees")) return { employees: [] };
        const existingRecord = {
          employee_number: "E-001",
          job_code: "J001",
          job: "Confidential existing job",
          department_code: "D001",
          department: "Confidential department",
          effective_date: "2024-01-01",
          salary: "98765.43",
          status: "Active",
          stamp: "EXISTING RECORD",
        };
        return {
          records: [existingRecord],
          current_assignment: existingRecord,
          counts: { active: 1 },
        };
      },
    };
  };

  try {
    const historyView = renderEmployeeList(
      "User",
      { 14: employee },
      {
        canViewJobHistory: false,
        canAddJobHistory: true,
        canEditJobHistory: true,
      },
      { actualJobHistory: true, runEffects: true }
    );
    assert.match(historyView, /Job History is not visible/);
    assert.match(historyView, /Add Job History/);
    assert.doesNotMatch(
      historyView,
      /Confidential existing job|EXISTING RECORD|98765\.43|<th[^>]*>Salary<\/th>/
    );
    assert.deepEqual(historyFetches, []);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Employee profile is read-only and hides Job History without View permission", () => {
  const employee = {
    employee_number: "E-001",
    first_name: "Anna",
    last_name: "Lee",
    gender: "F",
    birthdate: "1990-05-12",
    hire_date: "2020-03-01",
    sep_date: "",
  };
  const authorizedProfile = renderEmployeeProfile(
    "User",
    true,
    { 0: employee, 1: false }
  );
  assert.match(authorizedProfile, /Employee ID:/);
  assert.match(authorizedProfile, /Hire Date/);
  assert.match(authorizedProfile, /Separation Date/);
  assert.match(authorizedProfile, /Job History Timeline/);
  assert.match(authorizedProfile, /data-read-only="true"/);
  assert.match(authorizedProfile, /data-can-add="false"/);

  const restrictedProfile = renderEmployeeProfile(
    "User",
    false,
    { 0: employee, 1: false }
  );
  assert.match(restrictedProfile, /Job History is not visible/);
  assert.doesNotMatch(restrictedProfile, /Salary|Job History Timeline/);
});

test("Job History timeline distinguishes the current assignment and future rows", () => {
  const today = new Date().toISOString().slice(0, 10);
  const futureDate = `${new Date().getUTCFullYear() + 1}-01-01`;
  const current = {
    employee_number: "E-001",
    job_code: "J001",
    job: "Current Job",
    department_code: "D001",
    department: "Current Department",
    effective_date: today,
    salary: "1000",
    status: "Active",
    stamp: "CURRENT STAMP",
    is_deleted: false,
  };
  const future = {
    ...current,
    job_code: "J002",
    job: "Future Job",
    department: "Future Department",
    effective_date: futureDate,
    salary: "2000",
    stamp: "FUTURE STAMP",
  };
  const previous = {
    ...current,
    job_code: "J003",
    job: "Previous Job",
    effective_date: "2020-01-01",
    salary: "500",
    stamp: "PREVIOUS STAMP",
  };
  const historyHtml = renderJobHistoryList({
    0: [future, current, previous],
    1: current,
    2: { active: 3, inactive: 0, all: 3 },
    3: "all",
    4: false,
  });
  assert.match(historyHtml, /Current Job · Current Department/);
  assert.match(historyHtml, /Future-effective/);
  assert.match(historyHtml, /Current<\/span>/);
  const historyRows = historyHtml.slice(historyHtml.indexOf("<tbody>"));
  assert.ok(historyRows.indexOf("Future Job") < historyRows.indexOf("Current Job"));
  assert.doesNotMatch(historyHtml, /<th[^>]*>Actions<\/th>|>Edit<\/button>|>Delete<\/button>/);

  const emptyHistoryHtml = renderJobHistoryList({
    0: [],
    1: null,
    2: { active: 0, inactive: 0, all: 0 },
    3: "all",
    4: false,
  });
  assert.match(emptyHistoryHtml, /This employee has no Job History records/);
});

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

test("Employee API preserves raw status and deletion flags in inactive and all results", async () => {
  const inconsistentRows = [
    { ...employeeRows[0], status: "Inactive", is_deleted: false },
    { ...employeeRows[1], status: "Active", is_deleted: true },
  ];
  const { route } = createRoute("Admin", true, inconsistentRows);

  for (const deletion of ["inactive", "all"]) {
    const response = await route.GET(
      new Request(`http://localhost/api/employees?deletion=${deletion}`)
    );
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.deepEqual(
      result.employees.map(({ status, is_deleted }) => [status, is_deleted]),
      [
        ["Inactive", false],
        ["Active", true],
      ]
    );
  }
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
  assert.equal("is_deleted" in result.employees[0], false);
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

test("Employee profile API returns role-appropriate fields and allows admin review of inactive employees", async () => {
  const context = {
    params: Promise.resolve({ employeeNumber: "E-001" }),
  };
  const userRoute = createProfileRoute({ role: "User" });
  const userResponse = await userRoute.route.GET(
    new Request("http://localhost/api/employees/E-001"),
    context
  );
  assert.equal(userResponse.status, 200);
  assert.deepEqual((await userResponse.json()).employee, {
    employee_number: "E-001",
    first_name: "Anna",
    last_name: "Lee",
    gender: "F",
    birthdate: "1990-05-12",
    hire_date: "2020-03-01",
    sep_date: "",
  });
  assert.deepEqual(userRoute.queryCalls[0], {
    columns: "empno,firstname,lastname,gender,birthdate,hiredate,sepdate",
    filters: [
      ["empno", "E-001"],
      ["status", "Active"],
      ["is_deleted", false],
    ],
  });

  const adminRoute = createProfileRoute({
    role: "Admin",
    row: employeeRows[1],
  });
  const adminResponse = await adminRoute.route.GET(
    new Request("http://localhost/api/employees/E-002"),
    { params: Promise.resolve({ employeeNumber: "E-002" }) }
  );
  assert.equal(adminResponse.status, 200);
  assert.deepEqual((await adminResponse.json()).employee, {
    employee_number: "E-002",
    first_name: "Michael",
    last_name: "Stone",
    gender: "M",
    birthdate: "1988-11-03",
    hire_date: "2019-07-15",
    sep_date: "2025-12-31",
    status: "Inactive",
    stamp: "DELETED admin 2025-12-31 3:00 PM",
    is_deleted: true,
  });
  assert.match(adminRoute.queryCalls[0].columns, /status,stamp,is_deleted$/);
});

test("Employee profile API hides inactive records from Users and rejects unauthorized or invalid requests", async () => {
  const inactiveRoute = createProfileRoute({
    role: "User",
    row: employeeRows[1],
  });
  const inactiveResponse = await inactiveRoute.route.GET(
    new Request("http://localhost/api/employees/E-002"),
    { params: Promise.resolve({ employeeNumber: "E-002" }) }
  );
  assert.equal(inactiveResponse.status, 404);
  assert.deepEqual(await inactiveResponse.json(), {
    error: "Employee not found.",
  });

  const deniedRoute = createProfileRoute({ authorized: false });
  const deniedResponse = await deniedRoute.route.GET(
    new Request("http://localhost/api/employees/E-001"),
    { params: Promise.resolve({ employeeNumber: "E-001" }) }
  );
  assert.equal(deniedResponse.status, 403);
  assert.equal(deniedRoute.queryCalls.length, 0);

  const invalidRoute = createProfileRoute();
  const invalidResponse = await invalidRoute.route.GET(
    new Request("http://localhost/api/employees/TOOLONG"),
    { params: Promise.resolve({ employeeNumber: "TOOLONG" }) }
  );
  assert.equal(invalidResponse.status, 400);
  assert.equal(invalidRoute.queryCalls.length, 0);
});

const validEmployeeInput = {
  employee_number: "E-004",
  first_name: "Paula",
  last_name: "Reyes",
  gender: "F",
  birthdate: "1993-07-14",
  hire_date: "2021-08-02",
  sep_date: "",
};

test("Employee API creates records without accepting system-managed fields", async () => {
  const { collection, calls, rows } = createMutationRoute();
  const response = await collection.POST(
    new Request("http://localhost/api/employees", {
      method: "POST",
      body: JSON.stringify(validEmployeeInput),
    })
  );
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { employee_number: "E-004" });

  const insert = calls.find((call) => call.operation === "rpc");
  assert.equal(insert.name, "manage_employee");
  assert.deepEqual(insert.args, {
    p_action: "ADD",
    p_empno: "E-004",
    p_firstname: "Paula",
    p_lastname: "Reyes",
    p_gender: "F",
    p_birthdate: "1993-07-14",
    p_hiredate: "2021-08-02",
    p_sepdate: null,
    p_actor_auth_user_id: "employee-actor-id",
  });
  assert.equal("stamp" in insert.args, false);
  assert.equal("status" in insert.args, false);
  assert.equal("is_deleted" in insert.args, false);
  assert.equal(rows.get("E-004").stamp, "ADD test");
});

test("Employee API validates dates and Separation Date ordering before writing", async () => {
  const { collection, calls } = createMutationRoute();
  const response = await collection.POST(
    new Request("http://localhost/api/employees", {
      method: "POST",
      body: JSON.stringify({
        ...validEmployeeInput,
        birthdate: "2023-02-29",
        sep_date: "2021-08-01",
      }),
    })
  );
  assert.equal(response.status, 400);
  const result = await response.json();
  assert.match(result.fieldErrors.birthdate, /valid Birth Date/);
  assert.match(result.fieldErrors.sep_date, /earlier than Hire Date/);
  assert.equal(calls.some((call) => call.operation === "insert"), false);
});

test("Separation Date can be added, changed, and cleared independently of deletion state", async () => {
  const { collection, item, rows } = createMutationRoute();
  const created = await collection.POST(
    new Request("http://localhost/api/employees", {
      method: "POST",
      body: JSON.stringify({
        ...validEmployeeInput,
        sep_date: "2024-12-01",
      }),
    })
  );
  assert.equal(created.status, 201);
  assert.equal(rows.get("E-004").sepdate, "2024-12-01");
  assert.equal(rows.get("E-004").status, "Active");
  assert.equal(rows.get("E-004").is_deleted, false);

  const changed = await item.PUT(
    new Request("http://localhost/api/employees/E-004", {
      method: "PUT",
      body: JSON.stringify({ sep_date: "2025-01-15" }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-004" }) }
  );
  assert.equal(changed.status, 200);
  assert.equal(rows.get("E-004").sepdate, "2025-01-15");
  assert.equal(rows.get("E-004").status, "Active");
  assert.equal(rows.get("E-004").is_deleted, false);

  const cleared = await item.PUT(
    new Request("http://localhost/api/employees/E-004", {
      method: "PUT",
      body: JSON.stringify({ sep_date: "" }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-004" }) }
  );
  assert.equal(cleared.status, 200);
  assert.equal(rows.get("E-004").sepdate, null);
  assert.equal(rows.get("E-004").status, "Active");
  assert.equal(rows.get("E-004").is_deleted, false);
});

test("Employee API rejects duplicate Employee Numbers before insert", async () => {
  const { collection, calls } = createMutationRoute({
    initialRows: [employeeRows[0]],
  });
  const response = await collection.POST(
    new Request("http://localhost/api/employees", {
      method: "POST",
      body: JSON.stringify({
        ...validEmployeeInput,
        employee_number: "E-001",
      }),
    })
  );
  assert.equal(response.status, 409);
  assert.equal(calls.some((call) => call.operation === "insert"), false);
});

test("Employee API does not accept Stamp or status fields from clients", async () => {
  const { collection, calls } = createMutationRoute();
  const response = await collection.POST(
    new Request("http://localhost/api/employees", {
      method: "POST",
      body: JSON.stringify({
        ...validEmployeeInput,
        stamp: "ADD forged",
        status: "Inactive",
      }),
    })
  );
  assert.equal(response.status, 400);
  assert.equal(calls.some((call) => call.operation === "insert"), false);
});

test("Employee edit preserves omitted values and rejects number changes, duplicates, or inactive records", async () => {
  const current = {
    ...employeeRows[0],
    status: "Active",
    is_deleted: false,
  };
  const { item, calls, rows } = createMutationRoute({
    initialRows: [current, employeeRows[1]],
  });
  const response = await item.PUT(
    new Request("http://localhost/api/employees/E-001", {
      method: "PUT",
      body: JSON.stringify({ first_name: "Anne" }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-001" }) }
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { employee_number: "E-001" });
  const update = calls.find((call) => call.operation === "rpc");
  assert.equal(update.args.p_action, "EDIT");
  assert.equal(update.args.p_firstname, "Anne");
  assert.equal(update.args.p_lastname, "Lee");
  assert.equal(update.args.p_gender, "F");
  assert.equal(update.args.p_birthdate, "1990-05-12");
  assert.equal(update.args.p_hiredate, "2020-03-01");
  assert.equal(update.args.p_sepdate, null);
  assert.equal(update.args.p_empno, "E-001");
  assert.equal(update.args.p_actor_auth_user_id, "employee-actor-id");
  assert.equal("stamp" in update.args, false);
  assert.equal("status" in update.args, false);
  assert.equal(rows.get("E-001").lastname, "Lee");
  assert.equal(rows.get("E-001").gender, "F");
  assert.equal(rows.get("E-001").birthdate, "1990-05-12");
  assert.equal(rows.get("E-001").sepdate, null);
  assert.equal(rows.get("E-001").empno, "E-001");

  const rename = createMutationRoute({ initialRows: [current] });

  test("Employee edit clears explicitly empty optional fields and updates supplied values", async () => {
    const current = {
      ...employeeRows[0],
      status: "Active",
      is_deleted: false,
    };
    const cleared = createMutationRoute({ initialRows: [current] });
    const clearResponse = await cleared.item.PUT(
      new Request("http://localhost/api/employees/E-001", {
        method: "PUT",
        body: JSON.stringify({
          first_name: "",
          last_name: null,
          gender: "",
          birthdate: "",
          sep_date: null,
        }),
      }),
      { params: Promise.resolve({ employeeNumber: "E-001" }) }
    );

    assert.equal(clearResponse.status, 200);
    const clearCall = cleared.calls.find((call) => call.operation === "rpc");
    assert.equal(clearCall.args.p_firstname, null);
    assert.equal(clearCall.args.p_lastname, null);
    assert.equal(clearCall.args.p_gender, null);
    assert.equal(clearCall.args.p_birthdate, null);
    assert.equal(clearCall.args.p_sepdate, null);
    assert.equal(clearCall.args.p_hiredate, "2020-03-01");
    assert.equal(cleared.rows.get("E-001").firstname, null);
    assert.equal(cleared.rows.get("E-001").birthdate, null);

    const supplied = createMutationRoute({ initialRows: [current] });
    const suppliedResponse = await supplied.item.PUT(
      new Request("http://localhost/api/employees/E-001", {
        method: "PUT",
        body: JSON.stringify({
          first_name: "Mia",
          last_name: "Park",
          gender: "F",
          birthdate: "1995-01-02",
          hire_date: "2022-05-01",
          sep_date: "2024-12-01",
        }),
      }),
      { params: Promise.resolve({ employeeNumber: "E-001" }) }
    );

    assert.equal(suppliedResponse.status, 200);
    assert.deepEqual(
      [
        supplied.rows.get("E-001").firstname,
        supplied.rows.get("E-001").lastname,
        supplied.rows.get("E-001").gender,
        supplied.rows.get("E-001").birthdate,
        supplied.rows.get("E-001").hiredate,
        supplied.rows.get("E-001").sepdate,
      ],
      ["Mia", "Park", "F", "1995-01-02", "2022-05-01", "2024-12-01"]
    );
  });
  const renameResponse = await rename.item.PUT(
    new Request("http://localhost/api/employees/E-001", {
      method: "PUT",
      body: JSON.stringify({ employee_number: "E-004" }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-001" }) }
  );
  assert.equal(renameResponse.status, 400);
  assert.match((await renameResponse.json()).fieldErrors.employee_number, /cannot be changed/i);
  assert.equal(rename.calls.some((call) => call.operation === "rpc"), false);
  assert.equal(rename.rows.has("E-001"), true);
  assert.equal(rename.rows.has("E-004"), false);
  assert.equal(rename.rows.size, 1);

  const duplicate = createMutationRoute({
    initialRows: [current, employeeRows[1]],
  });
  const duplicateResponse = await duplicate.item.PUT(
    new Request("http://localhost/api/employees/E-001", {
      method: "PUT",
      body: JSON.stringify({ employee_number: "E-002" }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-001" }) }
  );
  assert.equal(duplicateResponse.status, 400);
  assert.equal(
    duplicate.calls.some((call) => call.operation === "rpc"),
    false
  );

  const inactive = createMutationRoute({
    initialRows: [{ ...employeeRows[1], is_deleted: true }],
  });
  const inactiveResponse = await inactive.item.PUT(
    new Request("http://localhost/api/employees/E-002", {
      method: "PUT",
      body: JSON.stringify({ first_name: "Updated" }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-002" }) }
  );
  assert.equal(inactiveResponse.status, 409);
  assert.equal(
    inactive.calls.some((call) => call.operation === "rpc"),
    false
  );
});

test("Employee write API rejects callers without the corresponding right", async () => {
  const { collection, item, calls } = createMutationRoute({
    authorized: false,
  });
  const create = await collection.POST(
    new Request("http://localhost/api/employees", {
      method: "POST",
      body: JSON.stringify(validEmployeeInput),
    })
  );
  const edit = await item.PUT(
    new Request("http://localhost/api/employees/E-001", {
      method: "PUT",
      body: JSON.stringify({ first_name: "Updated" }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-001" }) }
  );
  assert.equal(create.status, 403);
  assert.equal(edit.status, 403);
  assert.equal(calls.length, 0);
});

test("Employee delete and restore use the authenticated transition RPC without changing related data or Separation Date", async () => {
  const current = {
    ...employeeRows[0],
    sepdate: "2024-12-01",
    status: "Active",
    is_deleted: false,
  };
  const relatedRecords = [
    { type: "jobhistory", empno: "E-001", is_deleted: true },
    { type: "sales", empno: "E-001", is_deleted: true },
  ];
  const originalRelatedRecords = structuredClone(relatedRecords);
  const { item, calls, rows } = createMutationRoute({
    initialRows: [current],
    relatedRecords,
  });
  const context = { params: Promise.resolve({ employeeNumber: "E-001" }) };
  const deleted = await item.DELETE(
    new Request("http://localhost/api/employees/E-001", {
      method: "DELETE",
    }),
    context
  );

  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), { employee_number: "E-001" });
  assert.equal(rows.has("E-001"), true);
  assert.equal(rows.get("E-001").status, "Inactive");
  assert.equal(rows.get("E-001").is_deleted, true);
  assert.equal(rows.get("E-001").sepdate, "2024-12-01");
  assert.deepEqual(relatedRecords, originalRelatedRecords);

  const deleteCall = calls.find(
    (call) => call.name === "manage_employee_transition"
  );
  assert.deepEqual(deleteCall.args, {
    p_action: "DELETE",
    p_empno: "E-001",
    p_actor_auth_user_id: "employee-actor-id",
  });

  const restored = await item.PATCH(
    new Request("http://localhost/api/employees/E-001", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_deleted: false }),
    }),
    context
  );
  assert.equal(restored.status, 200);
  assert.deepEqual(await restored.json(), { employee_number: "E-001" });
  assert.equal(rows.has("E-001"), true);
  assert.equal(rows.get("E-001").status, "Active");
  assert.equal(rows.get("E-001").is_deleted, false);
  assert.equal(rows.get("E-001").sepdate, "2024-12-01");
  assert.deepEqual(relatedRecords, originalRelatedRecords);
  assert.equal(calls.at(-1).args.p_action, "RESTORE");
  assert.equal(calls.at(-1).args.p_actor_auth_user_id, "employee-actor-id");
});

test("Employee delete requires EMPLOYEE_DELETE and Users cannot restore", async () => {
  const current = {
    ...employeeRows[0],
    status: "Active",
    is_deleted: false,
  };
  const context = { params: Promise.resolve({ employeeNumber: "E-001" }) };
  const noDeleteRight = createMutationRoute({
    role: "User",
    rights: ["ADD_EMPLOYEE", "EDIT_EMPLOYEE"],
    initialRows: [current],
  });
  const deniedDelete = await noDeleteRight.item.DELETE(
    new Request("http://localhost/api/employees/E-001", {
      method: "DELETE",
    }),
    context
  );
  assert.equal(deniedDelete.status, 403);
  assert.equal(noDeleteRight.calls.length, 0);

  const userWithDeleteRight = createMutationRoute({
    role: "User",
    rights: ["DELETE_EMPLOYEE"],
    initialRows: [current],
  });
  const allowedDelete = await userWithDeleteRight.item.DELETE(
    new Request("http://localhost/api/employees/E-001", {
      method: "DELETE",
    }),
    context
  );
  assert.equal(allowedDelete.status, 200);
  assert.equal(userWithDeleteRight.rows.get("E-001").is_deleted, true);

  const deniedRestore = await userWithDeleteRight.item.PATCH(
    new Request("http://localhost/api/employees/E-001", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_deleted: false }),
    }),
    context
  );
  assert.equal(deniedRestore.status, 403);
  assert.equal(userWithDeleteRight.calls.length, 1);
  assert.equal(userWithDeleteRight.rows.get("E-001").is_deleted, true);
});

test("Restore transition rejects either inconsistent soft-delete state", async () => {
  const inconsistentStates = [
    { ...employeeRows[1], status: "Inactive", is_deleted: false },
    { ...employeeRows[0], status: "Active", is_deleted: true },
  ];
  for (const current of inconsistentStates) {
    const { item, rows, calls } = createMutationRoute({
      initialRows: [current],
    });
    const response = await item.PATCH(
      new Request(`http://localhost/api/employees/${current.empno}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_deleted: false }),
      }),
      { params: Promise.resolve({ employeeNumber: current.empno }) }
    );
    assert.equal(response.status, 404);
    assert.equal(rows.get(current.empno).status, current.status);
    assert.equal(rows.get(current.empno).is_deleted, current.is_deleted);
    assert.equal(calls[0].args.p_action, "RESTORE");
  }

  const superadmin = createMutationRoute({
    role: "Superadmin",
    initialRows: [{ ...employeeRows[1] }],
  });
  const restored = await superadmin.item.PATCH(
    new Request("http://localhost/api/employees/E-002", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_deleted: false }),
    }),
    { params: Promise.resolve({ employeeNumber: "E-002" }) }
  );
  assert.equal(restored.status, 200);
  assert.equal(superadmin.rows.get("E-002").status, "Active");
  assert.equal(superadmin.rows.get("E-002").is_deleted, false);
});

test("Employee deletion surfaces existing active-child restrictions", async () => {
  const current = {
    ...employeeRows[0],
    status: "Active",
    is_deleted: false,
  };
  const relatedRecords = [{ type: "jobhistory", empno: "E-001" }];
  const { item, rows, calls } = createMutationRoute({
    initialRows: [current],
    transitionError: {
      code: "P0001",
      message:
        "Cannot delete employee row: 1 active related record(s) still exist.",
    },
    relatedRecords,
  });
  const response = await item.DELETE(
    new Request("http://localhost/api/employees/E-001", {
      method: "DELETE",
    }),
    { params: Promise.resolve({ employeeNumber: "E-001" }) }
  );
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /active Job History or Sales/i);
  assert.equal(rows.has("E-001"), true);
  assert.equal(rows.get("E-001").status, "Active");
  assert.equal(rows.get("E-001").is_deleted, false);
  assert.deepEqual(relatedRecords, [{ type: "jobhistory", empno: "E-001" }]);
  assert.equal(calls.length, 1);
});

test("Employee transition migration is restricted and updates only soft-delete state", () => {
  const migration = readFileSync(
    new URL("../../db/migrations/042_employee_soft_delete_restore.sql", import.meta.url),
    "utf8"
  );
  const functionStart = migration.indexOf(
    "CREATE FUNCTION public.manage_employee_transition"
  );
  const functionEnd = migration.indexOf("$function$;", functionStart);
  assert.notEqual(functionStart, -1);
  assert.notEqual(functionEnd, -1);
  const rpc = migration.slice(functionStart, functionEnd);

  assert.match(rpc, /p_actor_auth_user_id UUID/);
  assert.match(rpc, /actor\.status = 'Active'/);
  assert.match(rpc, /actor\.approval_status = 'Approved'/);
  assert.match(rpc, /actor\.is_blocked = FALSE/);
  assert.match(rpc, /actor_role\.status = 'Active'/);
  assert.match(rpc, /permission\.code = 'EMPLOYEE_DELETE'/);
  assert.match(rpc, /actor_role = 'User' AND NOT EXISTS/);
  assert.match(rpc, /p_action = 'RESTORE'[\s\S]*?actor_role NOT IN \('Admin', 'Superadmin'\)/);
  assert.match(rpc, /set_config\('app\.username', actor_email, TRUE\)/);
  assert.match(rpc, /SET is_deleted = TRUE,\s+status = 'Inactive'/);
  assert.match(rpc, /SET is_deleted = FALSE,\s+status = 'Active'/);
  assert.match(
    rpc,
    /target\.status = 'Inactive'\s+AND target\.is_deleted = TRUE/
  );
  assert.doesNotMatch(rpc, /sepdate\s*=|DELETE\s+FROM/i);
  assert.match(migration, /FROM PUBLIC, anon, authenticated, service_role/);
  assert.match(migration, /TO service_role/);
  assert.match(migration, /confdeltype IN \('a', 'r'\)/);
  assert.doesNotMatch(migration, /CASCADE|DROP TRIGGER|ALTER TABLE/i);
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

test("Employee Add and Edit actions respect rights and inactive records", () => {
  const activeEmployee = {
    ...employeePayload(employeeRows[0]),
    status: "Active",
  };
  const inactiveEmployee = {
    ...employeePayload(employeeRows[1]),
    status: "Inactive",
  };

  const addHtml = renderEmployeeList(
    "User",
    { 4: false, 5: "" },
    { canAddEmployee: true }
  );
  assert.match(addHtml, /Add Employee/);
  assert.doesNotMatch(
    renderEmployeeList("User", { 4: false }, { canAddEmployee: false }),
    /Add Employee/
  );

  const activeHtml = renderEmployeeList(
    "Admin",
    { 0: [activeEmployee], 4: false, 5: "" },
    { canEditEmployee: true }
  );
  assert.match(activeHtml, />Edit<\/button>/);

  const inactiveHtml = renderEmployeeList(
    "Admin",
    { 0: [inactiveEmployee], 4: false, 5: "" },
    { canEditEmployee: true }
  );
  assert.doesNotMatch(inactiveHtml, />Edit<\/button>/);
});

test("Employee transition actions are limited by rights and role", () => {
  const activeEmployee = {
    ...employeePayload(employeeRows[0]),
    status: "Active",
  };
  const inactiveEmployee = {
    ...employeePayload(employeeRows[1]),
    status: "Inactive",
  };
  const userHtml = renderEmployeeList(
    "User",
    { 0: [activeEmployee], 4: false, 5: "" },
    { canDeleteEmployee: true, canRestoreEmployee: true }
  );
  assert.match(userHtml, />Delete<\/button>/);
  assert.doesNotMatch(userHtml, />Restore<\/button>/);

  const inactiveUserHtml = renderEmployeeList(
    "User",
    { 0: [activeEmployee], 4: false, 5: "" },
    { canDeleteEmployee: false }
  );
  assert.doesNotMatch(inactiveUserHtml, />Delete<\/button>/);

  const adminActiveHtml = renderEmployeeList(
    "Admin",
    { 0: [activeEmployee], 4: false, 5: "" },
    { canDeleteEmployee: true, canRestoreEmployee: true }
  );
  assert.match(adminActiveHtml, />Delete<\/button>/);
  assert.doesNotMatch(adminActiveHtml, />Restore<\/button>/);

  const adminInactiveHtml = renderEmployeeList(
    "Admin",
    { 0: [inactiveEmployee], 4: false, 5: "" },
    { canDeleteEmployee: true, canRestoreEmployee: true }
  );
  assert.doesNotMatch(adminInactiveHtml, />Delete<\/button>/);
  assert.match(adminInactiveHtml, />Restore<\/button>/);

  for (const inconsistentEmployee of [
    { ...inactiveEmployee, is_deleted: false },
    { ...activeEmployee, is_deleted: true },
  ]) {
    const html = renderEmployeeList(
      "Admin",
      { 0: [inconsistentEmployee], 4: false, 5: "" },
      { canDeleteEmployee: true, canRestoreEmployee: true }
    );
    assert.doesNotMatch(html, />Restore<\/button>/);
  }

  const superadminInactiveHtml = renderEmployeeList(
    "Superadmin",
    { 0: [inactiveEmployee], 4: false, 5: "" },
    { canRestoreEmployee: true }
  );
  assert.match(superadminInactiveHtml, />Restore<\/button>/);

  const source = readFileSync(
    new URL("../components/employee-list.tsx", import.meta.url),
    "utf8"
  );
  assert.match(source, /window\.confirm/);
  assert.match(source, /setRefreshVersion\(\(current\) => current \+ 1\)/);
});

test("Employee form contains editable master fields but no Job History or audit fields", () => {
  const createFormHtml = renderEmployeeList(
    "Admin",
    {
      4: false,
      5: "",
      6: {
        mode: "create",
        original_employee_number: null,
        employee_number: "",
        first_name: "",
        last_name: "",
        gender: "",
        birthdate: "",
        hire_date: "",
        sep_date: "",
      },
    }
  );
  const editFormHtml = renderEmployeeList(
    "Admin",
    {
      4: false,
      5: "",
      6: {
        mode: "edit",
        original_employee_number: "E-001",
        employee_number: "E-001",
        first_name: "Anna",
        last_name: "Lee",
        gender: "F",
        birthdate: "1990-05-12",
        hire_date: "2020-03-01",
        sep_date: "",
      },
    }
  );
  const form = createFormHtml.slice(
    createFormHtml.indexOf("<form"),
    createFormHtml.indexOf("</form>") + "</form>".length
  );
  const editForm = editFormHtml.slice(
    editFormHtml.indexOf("<form"),
    editFormHtml.indexOf("</form>") + "</form>".length
  );
  assert.match(form, /Employee Number/);
  assert.doesNotMatch(form, /readonly/);
  assert.match(editForm, /Employee Number/);
  assert.match(editForm, /readOnly/);
  assert.match(form, /First Name/);
  assert.match(form, /Last Name/);
  assert.match(form, /Birth Date/);
  assert.match(form, /Hire Date/);
  assert.match(form, /Separation Date/);
  assert.doesNotMatch(form, /Department|Job History|Stamp|Status/);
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
