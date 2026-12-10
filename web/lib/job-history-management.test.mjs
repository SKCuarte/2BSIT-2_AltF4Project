import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import ts from "typescript";
import { NextRequest, NextResponse } from "next/server.js";
import { findCurrentJobHistory } from "./job-history.mjs";

const require = createRequire(import.meta.url);
const root = new URL("../", import.meta.url);
const validation = loadTypeScriptModule("lib/job-history-validation.ts");

function loadTypeScriptModule(relativePath) {
  const filename = fileURLToPath(new URL(relativePath, root));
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
    require,
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

const { isJobHistoryDate, normalizeJobHistoryCode, parseJobHistorySalary } =
  validation;

function loadRoute(relativePath, imports) {
  const filename = fileURLToPath(new URL(relativePath, root));
  const source = readFileSync(filename, "utf8");
  const js = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  }).outputText;
  const loaded = { exports: {} };
  const localRequire = (name) =>
    Object.hasOwn(imports, name) ? imports[name] : require(name);
  new Function("require", "module", "exports", js)(
    localRequire,
    loaded,
    loaded.exports
  );
  return loaded.exports;
}

function request(path, method, body) {
  return new NextRequest(`http://localhost${path}`, {
    method,
    ...(body === undefined
      ? {}
      : {
          body: JSON.stringify(body),
          headers: { "Content-Type": "application/json" },
        }),
  });
}

function transitionAccess(role, rpc, status = "ok") {
  return {
    status,
    role,
    authUserId: "authenticated-actor-id",
    admin: { rpc },
  };
}

function loadItemRoute(access) {
  return loadRoute(
    "app/api/job-history/[employeeNumber]/[jobCode]/[effectiveDate]/route.ts",
    {
      "next/server": { NextRequest, NextResponse },
      "@/lib/job-history-validation": validation,
      "@/lib/require-right": {
        requireJobHistoryRight: async () => access,
      },
    }
  );
}

function loadCollectionRoute(access) {
  return loadRoute("app/api/job-history/route.ts", {
    "next/server": { NextRequest, NextResponse },
    "@/lib/job-history.mjs": { findCurrentJobHistory },
    "@/lib/job-history-validation": validation,
    "@/lib/require-right": {
      requireJobHistoryRight: async (action) =>
        typeof access === "function" ? access(action) : access,
    },
  });
}

function historyReadAccess(role, historyRows) {
  const rowsByTable = {
    jobhistory: historyRows,
    job: [
      { jobcode: "JH01", jobdesc: "Job One" },
      { jobcode: "JH02", jobdesc: "Job Two" },
      { jobcode: "JH03", jobdesc: "Job Three" },
    ],
    department: [{ deptcode: "D001", deptname: "Department One" }],
  };
  return {
    status: "ok",
    role,
    authUserId: "authenticated-actor-id",
    admin: {
      from(table) {
        const filters = [];
        const orders = [];
        const inclusions = [];
        const query = {
          select() {
            return this;
          },
          eq(column, value) {
            filters.push([column, value]);
            return this;
          },
          in(column, values) {
            inclusions.push([column, values]);
            return this;
          },
          order(column, options) {
            orders.push([column, options.ascending !== false]);
            return this;
          },
          then(resolve, reject) {
            let data = (rowsByTable[table] ?? []).filter((row) =>
              filters.every(([column, value]) => row[column] === value)
            ).filter((row) =>
              inclusions.every(([column, values]) => values.includes(row[column]))
            );
            for (const [column, ascending] of [...orders].reverse()) {
              data = [...data].sort((left, right) => {
                const result = String(left[column]).localeCompare(
                  String(right[column])
                );
                return ascending ? result : -result;
              });
            }
            return Promise.resolve({ data, error: null }).then(resolve, reject);
          },
        };
        return query;
      },
    },
  };
}

test("Job History field validation follows the professor schema limits", () => {
  assert.equal(normalizeJobHistoryCode(" J001 "), "J001");
  assert.equal(normalizeJobHistoryCode("123456"), null);
  assert.equal(isJobHistoryDate("2024-02-29"), true);
  assert.equal(isJobHistoryDate("2023-02-29"), false);
  assert.equal(parseJobHistorySalary("0"), "0.00");
  assert.equal(parseJobHistorySalary("99999999.99"), "99999999.99");
  assert.equal(parseJobHistorySalary("-1"), null);
  assert.equal(parseJobHistorySalary("100000000"), null);
  assert.equal(parseJobHistorySalary("1.234"), null);
});

test("Job History API accepts zero salary and rejects invalid salary values", async () => {
  const calls = [];
  const route = loadCollectionRoute(
    transitionAccess("User", async (...args) => {
      calls.push(args);
      return { data: true, error: null };
    })
  );
  const validFields = {
    employee_number: "E001",
    job_code: "J001",
    department_code: "D001",
    effective_date: "2024-01-01",
  };

  for (const salary of ["", "-0.01", "100000000", "1.234"]) {
    const response = await route.POST(
      request("/api/job-history", "POST", { ...validFields, salary })
    );
    assert.equal(response.status, 400, `salary ${JSON.stringify(salary)}`);
    assert.equal(calls.length, 0);
  }

  const zeroSalary = await route.POST(
    request("/api/job-history", "POST", { ...validFields, salary: "0" })
  );
  assert.equal(zeroSalary.status, 201);
  assert.equal(calls[0][1].p_salary, "0.00");
});

test("future and deleted rows cannot become the current Job History assignment", () => {
  const current = {
    effdate: "2025-01-01",
    is_deleted: false,
    job_code: "J002",
  };
  const result = findCurrentJobHistory(
    [
      { ...current, effdate: "2030-01-01", job_code: "FUTURE" },
      { ...current, is_deleted: true, job_code: "DELETED" },
      current,
      { ...current, effdate: "2024-01-01", job_code: "OLDER" },
    ],
    "2025-01-01"
  );
  assert.equal(result.job_code, "J002");
});

test("Job History API orders the timeline newest-first and selects the current eligible assignment", async () => {
  const today = new Date().toISOString().slice(0, 10);
  const route = loadCollectionRoute(
    historyReadAccess("Admin", [
      {
        empno: "E001",
        jobcode: "JH02",
        effdate: "2030-01-01",
        salary: "2000",
        deptcode: "D001",
        is_deleted: false,
        stamp: "CREATED admin 2024-01-01 9:00 AM",
      },
      {
        empno: "E001",
        jobcode: "JH03",
        effdate: "2031-01-01",
        salary: "3000",
        deptcode: "D001",
        is_deleted: true,
        stamp: "DELETE admin 2024-01-01 9:00 AM",
      },
      {
        empno: "E001",
        jobcode: "JH01",
        effdate: today,
        salary: "1000",
        deptcode: "D001",
        is_deleted: false,
        stamp: "CREATED admin 2024-01-01 9:00 AM",
      },
      {
        empno: "E001",
        jobcode: "JH02",
        effdate: "2025-01-01",
        salary: "1500",
        deptcode: "D001",
        is_deleted: false,
        stamp: "CREATED admin 2024-01-01 9:00 AM",
      },
      {
        empno: "E001",
        jobcode: "JH01",
        effdate: "2020-01-01",
        salary: "500",
        deptcode: "D001",
        is_deleted: false,
        stamp: "CREATED admin 2024-01-01 9:00 AM",
      },
    ])
  );

  const response = await route.GET(
    request("/api/job-history?employee_number=E001&deletion=all", "GET")
  );
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(
    result.records.map((record) => record.effective_date),
    ["2031-01-01", "2030-01-01", today, "2025-01-01", "2020-01-01"]
  );
  assert.equal(result.current_assignment.effective_date, today);
  assert.equal(result.current_assignment.job_code, "JH01");
});

test("Job History API scopes User rows and exposes inactive status and stamp only to administrators", async () => {
  const rows = [
    {
      empno: "E001",
      jobcode: "JH01",
      effdate: "2024-01-01",
      salary: "1000",
      deptcode: "D001",
      is_deleted: false,
      stamp: "CREATE user 2024-01-01",
    },
    {
      empno: "E001",
      jobcode: "JH02",
      effdate: "2023-01-01",
      salary: "900",
      deptcode: "D001",
      is_deleted: true,
      stamp: "DELETE admin 2023-01-01",
    },
  ];
  const userRoute = loadCollectionRoute(historyReadAccess("User", rows));
  const userResponse = await userRoute.GET(
    request("/api/job-history?employee_number=E001&deletion=active", "GET")
  );
  const userResult = await userResponse.json();
  assert.equal(userResponse.status, 200);
  assert.deepEqual(userResult.records.map((record) => record.job_code), ["JH01"]);

  const deniedInactiveResponse = await userRoute.GET(
    request("/api/job-history?employee_number=E001&deletion=inactive", "GET")
  );
  assert.equal(deniedInactiveResponse.status, 403);

  const adminRoute = loadCollectionRoute(historyReadAccess("Admin", rows));
  const adminResponse = await adminRoute.GET(
    request("/api/job-history?employee_number=E001&deletion=inactive", "GET")
  );
  const adminResult = await adminResponse.json();
  assert.equal(adminResponse.status, 200);
  assert.equal(adminResult.records[0].status, "Inactive");
  assert.equal(adminResult.records[0].stamp, "DELETE admin 2023-01-01");
  assert.equal(adminResult.records[0].is_deleted, true);
});

test("Job History API returns an empty timeline with no current assignment when no rows exist", async () => {
  const route = loadCollectionRoute(historyReadAccess("User", []));
  const response = await route.GET(
    request("/api/job-history?employee_number=E001", "GET")
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    records: [],
    current_assignment: null,
    counts: { active: 0 },
  });
});

test("active record edits call the actor-authorized EDIT RPC with strict fields", async () => {
  const calls = [];
  const route = loadItemRoute(
    transitionAccess("User", async (...args) => {
      calls.push(args);
      return { data: true, error: null };
    })
  );
  const response = await route.PUT(
    request(
      "/api/job-history/E001/J001/2024-01-01",
      "PUT",
      {
        job_code: "J002",
        department_code: "D001",
        effective_date: "2024-02-01",
        salary: "45000",
      }
    ),
    {
      params: Promise.resolve({
        employeeNumber: "E001",
        jobCode: "J001",
        effectiveDate: "2024-01-01",
      }),
    }
  );
  assert.equal(response.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], "manage_jobhistory");
  assert.equal(calls[0][1].p_action, "EDIT");
  assert.equal(calls[0][1].p_original_effdate, "2024-01-01");
  assert.equal(calls[0][1].p_salary, "45000.00");
  assert.equal(calls[0][1].p_actor_auth_user_id, "authenticated-actor-id");
});

test("User mutations return identifiers only, never Job History salary or rows", async () => {
  const calls = [];
  const route = loadItemRoute(
    transitionAccess("User", async (...args) => {
      calls.push(args);
      return { data: true, error: null };
    })
  );
  const context = {
    params: Promise.resolve({
      employeeNumber: "E001",
      jobCode: "J001",
      effectiveDate: "2024-01-01",
    }),
  };

  const edited = await route.PUT(
    request("/api/job-history/E001/J001/2024-01-01", "PUT", {
      job_code: "J002",
      department_code: "D001",
      effective_date: "2024-02-01",
      salary: "45000",
    }),
    context
  );
  assert.equal(edited.status, 200);
  assert.deepEqual(await edited.json(), {
    employee_number: "E001",
    job_code: "J002",
    effective_date: "2024-02-01",
  });

  const deleted = await route.DELETE(
    request("/api/job-history/E001/J001/2024-01-01", "DELETE"),
    context
  );
  assert.equal(deleted.status, 200);
  assert.deepEqual(await deleted.json(), {
    employee_number: "E001",
    job_code: "J001",
    effective_date: "2024-01-01",
  });
  assert.equal(calls.length, 2);
});

test("User without View cannot query Job History or receive salary in a GET error", async () => {
  let historyQueries = 0;
  const requestedActions = [];
  const access = {
    status: "forbidden",
    role: "User",
    grants: [{ module: "HR", action: "EDIT_JOB_HISTORY" }],
    admin: {
      from() {
        historyQueries += 1;
        throw new Error("History query must not run");
      },
    },
  };
  const route = loadCollectionRoute((action) => {
    requestedActions.push(action);
    return access;
  });

  const response = await route.GET(
    request("/api/job-history?employee_number=E001", "GET")
  );
  assert.equal(response.status, 403);
  assert.deepEqual(requestedActions, ["VIEW_JOB_HISTORY"]);
  assert.deepEqual(await response.json(), {
    error: "You do not have access to Job History.",
  });
  assert.equal(historyQueries, 0);
});

test("authorized Job History creation calls ADD and rejects invalid required fields", async () => {
  const calls = [];
  const route = loadCollectionRoute(
    transitionAccess("User", async (...args) => {
      calls.push(args);
      return { data: true, error: null };
    })
  );
  const invalid = await route.POST(
    request("/api/job-history", "POST", {
      employee_number: "E001",
      job_code: "J001",
      department_code: "D001",
      effective_date: "2024-01-01",
      salary: "",
    })
  );
  assert.equal(invalid.status, 400);
  assert.equal(calls.length, 0);

  const created = await route.POST(
    request("/api/job-history", "POST", {
      employee_number: "E001",
      job_code: "J001",
      department_code: "D001",
      effective_date: "2024-01-01",
      salary: "1000",
    })
  );
  assert.equal(created.status, 201);
  assert.equal(calls[0][0], "manage_jobhistory");
  assert.equal(calls[0][1].p_action, "ADD");
  assert.equal(calls[0][1].p_empno, "E001");
  assert.equal(calls[0][1].p_actor_auth_user_id, "authenticated-actor-id");
});

test("Job History API reports invalid Employee, Job, and Department references", async () => {
  const route = loadCollectionRoute(
    transitionAccess("Admin", async () => ({
      data: null,
      error: { code: "23503" },
    }))
  );
  const response = await route.POST(
    request("/api/job-history", "POST", {
      employee_number: "E999",
      job_code: "JH99",
      department_code: "D999",
      effective_date: "2024-01-01",
      salary: "1000",
    })
  );
  const result = await response.json();

  assert.equal(response.status, 409);
  assert.match(result.error, /active Employee, Job, and Department/);
});

test("delete and restore use soft-delete RPC actions; Users cannot restore", async () => {
  const calls = [];
  const rpc = async (...args) => {
    calls.push(args);
    return { data: true, error: null };
  };
  const route = loadItemRoute(transitionAccess("Admin", rpc));
  const context = {
    params: Promise.resolve({
      employeeNumber: "E001",
      jobCode: "J001",
      effectiveDate: "2024-01-01",
    }),
  };

  const deleted = await route.DELETE(
    request("/api/job-history/E001/J001/2024-01-01", "DELETE"),
    context
  );
  assert.equal(deleted.status, 200);
  assert.equal(calls[0][1].p_action, "DELETE");
  assert.equal(calls[0][1].p_jobcode, null);

  const restored = await route.PATCH(
    request(
      "/api/job-history/E001/J001/2024-01-01",
      "PATCH",
      { is_deleted: false }
    ),
    context
  );
  assert.equal(restored.status, 200);
  assert.equal(calls[1][1].p_action, "RESTORE");

  const userCalls = [];
  const userRoute = loadItemRoute(
    transitionAccess("User", async (...args) => {
      userCalls.push(args);
      return { data: true, error: null };
    })
  );
  const denied = await userRoute.PATCH(
    request(
      "/api/job-history/E001/J001/2024-01-01",
      "PATCH",
      { is_deleted: false }
    ),
    context
  );
  assert.equal(denied.status, 403);
  assert.equal(userCalls.length, 0);
});

test("unauthorized edit is rejected before the RPC and duplicate conflicts return 409", async () => {
  let callCount = 0;
  const deniedRoute = loadItemRoute({
    status: "forbidden",
  });
  const denied = await deniedRoute.PUT(
    request(
      "/api/job-history/E001/J001/2024-01-01",
      "PUT",
      {
        job_code: "J001",
        department_code: "D001",
        effective_date: "2024-01-01",
        salary: "1000",
      }
    ),
    {
      params: Promise.resolve({
        employeeNumber: "E001",
        jobCode: "J001",
        effectiveDate: "2024-01-01",
      }),
    }
  );
  assert.equal(denied.status, 403);

  const conflictRoute = loadItemRoute(
    transitionAccess("Admin", async () => {
      callCount += 1;
      return { data: null, error: { code: "23505" } };
    })
  );
  const conflict = await conflictRoute.PATCH(
    request(
      "/api/job-history/E001/J001/2024-01-01",
      "PATCH",
      { is_deleted: false }
    ),
    {
      params: Promise.resolve({
        employeeNumber: "E001",
        jobCode: "J001",
        effectiveDate: "2024-01-01",
      }),
    }
  );
  assert.equal(conflict.status, 409);
  assert.equal(callCount, 1);
});

test("Job History UI preserves the required table order and role-gated actions", () => {
  const source = readFileSync(
    new URL("../components/job-history-list.tsx", import.meta.url),
    "utf8"
  );
  const headers = [
    "Eff Date",
    "Job",
    "Department",
    "Salary",
    "Status",
    "Stamp",
    "Actions",
  ];
  let previousIndex = -1;
  for (const header of headers) {
    const index = source.indexOf(`<th scope="col">${header}</th>`);
    assert.ok(index > previousIndex, `${header} must retain the required order`);
    previousIndex = index;
  }
  assert.doesNotMatch(source, /<th[^>]*>Employee<\/th>/);
  assert.match(source, /canRestoreJobHistory/);
  assert.match(source, /window\.confirm/);
  assert.match(source, /employee_number: selectedEmployee/);
});

test("Job History migration and isolated CI verification cover auth, history, and audit", () => {
  const migration = readFileSync(
    new URL("../../db/migrations/047_jobhistory_management.sql", import.meta.url),
    "utf8"
  );
  const verification = readFileSync(
    new URL("../../db/verification/jobhistory_management_verification.sql", import.meta.url),
    "utf8"
  );
  const workflow = readFileSync(
    new URL("../../.github/workflows/hope-migrations.yml", import.meta.url),
    "utf8"
  );
  const rlsMigration = readFileSync(
    new URL("../../db/migrations/048_lock_down_lowercase_hr_tables.sql", import.meta.url),
    "utf8"
  );
  const rlsVerification = readFileSync(
    new URL("../../db/verification/lowercase_hr_rls_verification.sql", import.meta.url),
    "utf8"
  );

  assert.match(migration, /uq_jobhistory_active_empno_effdate/);
  assert.match(migration, /SET is_deleted = TRUE/);
  assert.match(migration, /SET is_deleted = FALSE/);
  assert.match(migration, /actor_role NOT IN \('Admin', 'Superadmin'\)/);
  assert.match(migration, /service_role/);
  assert.match(migration, /trg_set_stamp/);
  assert.match(migration, /trg_audit_log/);
  assert.match(migration, /jobhistory_biu_sync_status/);
  assert.doesNotMatch(
    migration,
    /DROP TABLE|DROP COLUMN|TRUNCATE|DELETE FROM public\.jobhistory/i
  );

  assert.match(verification, /current_database\(\) <> 'hope_test_development'/);
  assert.match(verification, /JOBHISTORY_ADD/);
  assert.match(verification, /JOBHISTORY_EDIT/);
  assert.match(verification, /JOBHISTORY_DELETE/);
  assert.match(migration, /Only administrators can restore Job History/);
  assert.match(verification, /action_by = 'emp\.admin@ci\.invalid'/);
  assert.match(verification, /ROLLBACK;/);
  assert.match(workflow, /PENDING 047_jobhistory_management\.sql/);
  assert.match(workflow, /APPLIED 047_jobhistory_management\.sql/);
  assert.match(workflow, /db\/verification\/jobhistory_management_verification\.sql/);
  assert.match(rlsMigration, /ALTER TABLE public\.employee ENABLE ROW LEVEL SECURITY/);
  assert.match(rlsMigration, /ALTER TABLE public\.department ENABLE ROW LEVEL SECURITY/);
  assert.match(rlsMigration, /ALTER TABLE public\.job ENABLE ROW LEVEL SECURITY/);
  assert.match(rlsMigration, /ALTER TABLE public\.jobhistory ENABLE ROW LEVEL SECURITY/);
  assert.match(rlsMigration, /FROM PUBLIC, anon, authenticated/);
  assert.match(rlsMigration, /TO service_role/);
  assert.doesNotMatch(rlsMigration, /CREATE POLICY|public\."(?:EMPLOYEE|DEPARTMENT|JOB|JOBHISTORY)"/);
  assert.match(rlsVerification, /has_table_privilege/);
  assert.match(rlsVerification, /has_function_privilege/);
  assert.match(rlsVerification, /ROLLBACK;/);
  assert.match(workflow, /PENDING 048_lock_down_lowercase_hr_tables\.sql/);
  assert.match(workflow, /APPLIED 048_lock_down_lowercase_hr_tables\.sql/);
  assert.match(workflow, /db\/verification\/lowercase_hr_rls_verification\.sql/);
  for (const existingHrVerification of [
    "employee_soft_delete_restore_verification.sql",
    "module_access_department_verification.sql",
    "job_crud_verification.sql",
    "jobhistory_management_verification.sql",
  ]) {
    assert.ok(
      workflow.includes(existingHrVerification),
      `CI must retain existing HR RPC verification: ${existingHrVerification}`
    );
  }
});
