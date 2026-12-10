import { NextResponse } from "next/server";
import { requireReportAccess } from "@/lib/require-right";
import { getManilaBusinessDate } from "@/lib/product-list";
import {
  formatEmployeeOption,
  getEmployeeReportStatus,
  getLatestApplicablePrices,
  isActiveNotSeparated,
  validateTopReportFilters,
} from "@/lib/reports-data.mjs";
import { REPORTS } from "@/lib/dashboard-policy.mjs";
import {
  getTopReportData,
  TopReportDataError,
  type TopReportSlug,
} from "@/lib/reports-top-data";

type ReportContext = {
  params: Promise<{ report: string }>;
};

function isTopReportSlug(report: string): report is TopReportSlug {
  return report === "top-customers" ||
    report === "top-products" ||
    report === "top-sales";
}

type RawEmployee = {
  empno: string;
  firstname: string | null;
  lastname: string | null;
  gender?: string | null;
  birthdate?: string | null;
  hiredate?: string;
  sepdate?: string | null;
  status?: "Active" | "Inactive";
  is_deleted?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function databaseErrorCode(error: unknown) {
  return typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof error.code === "string"
    ? error.code
    : "unknown";
}

function unavailableReport(operation: string, error: unknown) {
  console.error(`${operation} failed:`, {
    code: databaseErrorCode(error),
  });
  return NextResponse.json(
    { error: "Unable to load this report. Please try again." },
    { status: 503 }
  );
}

function authorizationError(
  authorization: Exclude<
    Awaited<ReturnType<typeof requireReportAccess>>,
    { status: "ok" }
  >
) {
  const status =
    authorization.status === "unauthenticated"
      ? 401
      : authorization.status === "unavailable"
        ? 503
        : 403;
  return NextResponse.json(
    {
      error:
        status === 401
          ? "Sign in to view this report."
          : status === 403
            ? "You do not have permission to view this report."
            : "Report access is temporarily unavailable.",
    },
    { status }
  );
}

function validProduct(value: unknown): value is {
  prodcode: string;
  description: string | null;
  unit: string | null;
  is_deleted: boolean;
} {
  return isRecord(value) &&
    typeof value.prodcode === "string" &&
    (typeof value.description === "string" || value.description === null) &&
    (typeof value.unit === "string" || value.unit === null) &&
    typeof value.is_deleted === "boolean";
}

function validPrice(value: unknown): value is {
  prodcode: string;
  effdate: string;
  unitprice: number | string | null;
} {
  return isRecord(value) &&
    typeof value.prodcode === "string" &&
    typeof value.effdate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.effdate) &&
    (value.unitprice === null ||
      ((typeof value.unitprice === "number" ||
        typeof value.unitprice === "string") &&
        Number.isFinite(Number(value.unitprice))));
}

function validEmployee(value: unknown): value is Required<RawEmployee> {
  return isRecord(value) &&
    typeof value.empno === "string" &&
    (typeof value.firstname === "string" || value.firstname === null) &&
    (typeof value.lastname === "string" || value.lastname === null) &&
    (typeof value.gender === "string" || value.gender === null) &&
    (typeof value.birthdate === "string" || value.birthdate === null) &&
    typeof value.hiredate === "string" &&
    (typeof value.sepdate === "string" || value.sepdate === null) &&
    (value.status === "Active" || value.status === "Inactive") &&
    typeof value.is_deleted === "boolean";
}

function validEmployeeOption(value: unknown): value is {
  empno: string;
  firstname: string | null;
  lastname: string | null;
} {
  return isRecord(value) &&
    typeof value.empno === "string" &&
    (typeof value.firstname === "string" || value.firstname === null) &&
    (typeof value.lastname === "string" || value.lastname === null);
}

function validHistory(value: unknown): value is {
  empno: string;
  jobcode: string;
  effdate: string;
  salary: number | string | null;
  deptcode: string | null;
  is_deleted: boolean;
  stamp: string | null;
} {
  return isRecord(value) &&
    typeof value.empno === "string" &&
    typeof value.jobcode === "string" &&
    typeof value.effdate === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.effdate) &&
    (value.salary === null ||
      ((typeof value.salary === "number" || typeof value.salary === "string") &&
        Number.isFinite(Number(value.salary)))) &&
    (typeof value.deptcode === "string" || value.deptcode === null) &&
    typeof value.is_deleted === "boolean" &&
    (typeof value.stamp === "string" || value.stamp === null);
}

export async function GET(request: Request, context: ReportContext) {
  const { report } = await context.params;
  if (!REPORTS.some((item) => item.slug === report)) {
    return NextResponse.json({ error: "Report not found." }, { status: 404 });
  }

  const authorization = await requireReportAccess(report);
  if (authorization.status !== "ok") {
    return authorizationError(authorization);
  }

  const { admin } = authorization;
  const cacheHeaders = { "Cache-Control": "private, no-store" };

  if (isTopReportSlug(report)) {
    const searchParams = new URL(request.url).searchParams;
    if (["from", "to", "topN"].some((key) => searchParams.getAll(key).length > 1)) {
      return NextResponse.json(
        { error: "Provide each report filter only once." },
        { status: 400 }
      );
    }
    const validation = validateTopReportFilters({
      from: searchParams.get("from"),
      to: searchParams.get("to"),
      topN: searchParams.get("topN"),
    });
    if (!validation.filters) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    try {
      const reportData = await getTopReportData(
        admin,
        report,
        validation.filters
      );
      return NextResponse.json(reportData, { headers: cacheHeaders });
    } catch (error) {
      if (
        error instanceof TopReportDataError &&
        error.code === "unresolved_historical_price"
      ) {
        return NextResponse.json(
          { error: error.message },
          { status: 422, headers: cacheHeaders }
        );
      }
      return unavailableReport(`${report} report query`, error);
    }
  }

  if (report === "product-master-list") {
    let productsResult;
    try {
      productsResult = await admin
        .from("product")
        .select("prodcode,description,unit,is_deleted")
        .order("prodcode", { ascending: true });
    } catch (error) {
      return unavailableReport("Product Master List product query", error);
    }

    if (productsResult.error || !Array.isArray(productsResult.data)) {
      return unavailableReport(
        "Product Master List product query",
        productsResult.error ?? "invalid_result"
      );
    }
    if (!productsResult.data.every(validProduct)) {
      return unavailableReport(
        "Product Master List product query",
        "invalid_result"
      );
    }

    const targetDate = getManilaBusinessDate();
    let pricesResult: { data: unknown[] | null; error: { code?: string } | null };
    try {
      pricesResult = productsResult.data.length
        ? await admin
            .from("pricehist")
            .select("prodcode,effdate,unitprice")
            .in(
              "prodcode",
              productsResult.data.map((product) => product.prodcode)
            )
            .lte("effdate", targetDate)
            .order("effdate", { ascending: false })
        : { data: [], error: null };
    } catch (error) {
      return unavailableReport("Product Master List price query", error);
    }

    if (pricesResult.error || !Array.isArray(pricesResult.data)) {
      return unavailableReport(
        "Product Master List price query",
        pricesResult.error ?? "invalid_result"
      );
    }
    if (!pricesResult.data.every(validPrice)) {
      return unavailableReport(
        "Product Master List price query",
        "invalid_result"
      );
    }

    const currentPrices = getLatestApplicablePrices(
      pricesResult.data,
      targetDate
    );
    return NextResponse.json(
      {
        products: productsResult.data.map((product) => ({
          product_id: product.prodcode,
          description: product.description,
          unit: product.unit,
          current_price: currentPrices.get(product.prodcode) ?? null,
        })),
      },
      { headers: cacheHeaders }
    );
  }

  if (report === "active-employees" || report === "all-employees") {
    let query = admin
      .from("employee")
      .select(
        "empno,lastname,firstname,gender,birthdate,hiredate,sepdate,status,is_deleted"
      );
    if (report === "active-employees") {
      query = query
        .eq("status", "Active")
        .eq("is_deleted", false)
        .is("sepdate", null);
    }

    let employeesResult;
    try {
      employeesResult = await query.order("empno", { ascending: true });
    } catch (error) {
      return unavailableReport("Employee report query", error);
    }

    if (employeesResult.error || !Array.isArray(employeesResult.data)) {
      return unavailableReport(
        "Employee report query",
        employeesResult.error ?? "invalid_result"
      );
    }
    if (!employeesResult.data.every(validEmployee)) {
      return unavailableReport("Employee report query", "invalid_result");
    }

    const employees = employeesResult.data
      .filter((employee) =>
        report === "active-employees"
          ? isActiveNotSeparated(employee)
          : true
      )
      .map((employee) => ({
        employee_number: employee.empno,
        last_name: employee.lastname ?? "",
        first_name: employee.firstname ?? "",
        gender: employee.gender ?? "",
        birth_date: employee.birthdate,
        hire_date: employee.hiredate,
        separation_date: employee.sepdate,
        status: getEmployeeReportStatus(employee.status, employee.is_deleted),
      }));

    return NextResponse.json({ employees }, { headers: cacheHeaders });
  }

  const rawEmployeeNumber =
    new URL(request.url).searchParams.get("employee_number");
  const employeeNumber = rawEmployeeNumber?.trim() ?? null;
  if (
    rawEmployeeNumber !== null &&
    (!employeeNumber ||
      employeeNumber.length > 5 ||
      /[\u0000-\u001f\u007f]/.test(rawEmployeeNumber))
  ) {
    return NextResponse.json(
      { error: "Select a valid Employee." },
      { status: 400 }
    );
  }

  let employeeResult;
  try {
    employeeResult = await admin
      .from("employee")
      .select("empno,firstname,lastname")
      .order("empno", { ascending: true });
  } catch (error) {
    return unavailableReport("Employee Job History employee query", error);
  }
  if (employeeResult.error || !Array.isArray(employeeResult.data)) {
    return unavailableReport(
      "Employee Job History employee query",
      employeeResult.error ?? "invalid_result"
    );
  }
  if (!employeeResult.data.every(validEmployeeOption)) {
    return unavailableReport(
      "Employee Job History employee query",
      "invalid_result"
    );
  }

  const employees = employeeResult.data.map((employee) => ({
    employee_number: employee.empno,
    first_name: employee.firstname ?? "",
    last_name: employee.lastname ?? "",
    label: formatEmployeeOption(employee),
  }));
  if (employeeNumber === null) {
    return NextResponse.json(
      { employees, records: null },
      { headers: cacheHeaders }
    );
  }

  if (!employees.some((employee) => employee.employee_number === employeeNumber)) {
    return NextResponse.json(
      { error: "The selected Employee could not be found." },
      { status: 404 }
    );
  }

  let historyResult;
  try {
    historyResult = await admin
      .from("jobhistory")
      .select("empno,jobcode,effdate,salary,deptcode,is_deleted,stamp")
      .eq("empno", employeeNumber)
      .order("effdate", { ascending: true })
      .order("jobcode", { ascending: true })
      .order("deptcode", { ascending: true });
  } catch (error) {
    return unavailableReport("Employee Job History query", error);
  }
  if (historyResult.error || !Array.isArray(historyResult.data)) {
    return unavailableReport(
      "Employee Job History query",
      historyResult.error ?? "invalid_result"
    );
  }
  if (!historyResult.data.every(validHistory)) {
    return unavailableReport("Employee Job History query", "invalid_result");
  }

  const jobCodes = [...new Set(historyResult.data.map((row) => row.jobcode))];
  const departmentCodes = [
    ...new Set(
      historyResult.data.flatMap((row) =>
        row.deptcode === null ? [] : [row.deptcode]
      )
    ),
  ];

  let jobsResult: { data: unknown[] | null; error: { code?: string } | null };
  let departmentsResult: {
    data: unknown[] | null;
    error: { code?: string } | null;
  };
  try {
    [jobsResult, departmentsResult] = await Promise.all([
      jobCodes.length
        ? admin.from("job").select("jobcode,jobdesc").in("jobcode", jobCodes)
        : Promise.resolve({ data: [], error: null }),
      departmentCodes.length
        ? admin
            .from("department")
            .select("deptcode,deptname")
            .in("deptcode", departmentCodes)
        : Promise.resolve({ data: [], error: null }),
    ]);
  } catch (error) {
    return unavailableReport("Employee Job History labels query", error);
  }
  if (
    jobsResult.error ||
    departmentsResult.error ||
    !Array.isArray(jobsResult.data) ||
    !Array.isArray(departmentsResult.data)
  ) {
    return unavailableReport(
      "Employee Job History labels query",
      jobsResult.error ?? departmentsResult.error ?? "invalid_result"
    );
  }

  const jobLabels = new Map<string, string>();
  for (const row of jobsResult.data) {
    if (
      !isRecord(row) ||
      typeof row.jobcode !== "string" ||
      (typeof row.jobdesc !== "string" && row.jobdesc !== null)
    ) {
      return unavailableReport(
        "Employee Job History job labels query",
        "invalid_result"
      );
    }
    jobLabels.set(row.jobcode, row.jobdesc ?? "");
  }
  const departmentLabels = new Map<string, string>();
  for (const row of departmentsResult.data) {
    if (
      !isRecord(row) ||
      typeof row.deptcode !== "string" ||
      (typeof row.deptname !== "string" && row.deptname !== null)
    ) {
      return unavailableReport(
        "Employee Job History department labels query",
        "invalid_result"
      );
    }
    departmentLabels.set(row.deptcode, row.deptname ?? "");
  }

  const selectedEmployee = employees.find(
    (employee) => employee.employee_number === employeeNumber
  );
  if (!selectedEmployee) {
    return unavailableReport(
      "Employee Job History employee lookup",
      "invalid_result"
    );
  }

  const records = historyResult.data.map((row) => ({
    employee_number: row.empno,
    employee_name:
      [selectedEmployee.first_name, selectedEmployee.last_name]
        .filter(Boolean)
        .join(" ") || row.empno,
    job_code: row.jobcode,
    job_title: jobLabels.get(row.jobcode) || row.jobcode,
    department_code: row.deptcode,
    department_name: row.deptcode
      ? departmentLabels.get(row.deptcode) || row.deptcode
      : "",
    effective_date: row.effdate,
    salary: row.salary === null ? null : String(row.salary),
    status: row.is_deleted ? "Inactive" : "Active",
    stamp: row.stamp ?? "",
  }));

  return NextResponse.json(
    { employees, records },
    { headers: cacheHeaders }
  );
}
