"use client";

import { useEffect, useState } from "react";
import {
  formatReportDate,
  TOP_REPORT_COLUMNS,
  TOP_REPORT_DEFAULT_N,
  TOP_REPORT_MAX_N,
  validateTopReportFilters,
} from "@/lib/reports-data.mjs";
import { formatProductPrice } from "@/lib/product-list";

type ReportSlug =
  | "product-master-list"
  | "active-employees"
  | "all-employees"
  | "employee-job-history"
  | "top-customers"
  | "top-products"
  | "top-sales";

type TopReportSlug = "top-customers" | "top-products" | "top-sales";

type ProductRow = {
  product_id: string;
  description: string | null;
  unit: string | null;
  current_price: string | null;
};

type EmployeeRow = {
  employee_number: string;
  last_name: string;
  first_name: string;
  gender: string;
  birth_date: string | null;
  hire_date: string;
  separation_date: string | null;
  status: "Active" | "Inactive";
};

type EmployeeOption = {
  employee_number: string;
  first_name: string;
  last_name: string;
  label: string;
};

type HistoryRow = {
  employee_number: string;
  employee_name: string;
  job_code: string;
  job_title: string;
  department_code: string | null;
  department_name: string;
  effective_date: string;
  salary: string | null;
  status: "Active" | "Inactive";
  stamp: string;
};

type TopCustomerRow = {
  rank: number;
  cust_no: string;
  customer_name: string;
  total_sales: string;
};

type TopProductRow = {
  rank: number;
  prod_code: string;
  description: string | null;
  qty_sold: string;
  sales_amount: string;
};

type TopSaleRow = {
  rank: number;
  trans_no: string;
  date: string;
  customer: string | null;
  employee: string | null;
  total: string;
};

type ReportData = {
  products?: ProductRow[];
  employees?: EmployeeRow[] | EmployeeOption[];
  records?: HistoryRow[] | null;
  customers?: TopCustomerRow[];
  top_products?: TopProductRow[];
  top_sales?: TopSaleRow[];
};

const REPORT_TITLES: Record<ReportSlug, string> = {
  "product-master-list": "Product Master List",
  "active-employees": "Active Employees",
  "all-employees": "All Employees",
  "employee-job-history": "Employee Job History",
  "top-customers": "Top Customers",
  "top-products": "Top Products",
  "top-sales": "Top Sales",
};

function isTopReport(report: ReportSlug): report is TopReportSlug {
  return report === "top-customers" ||
    report === "top-products" ||
    report === "top-sales";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNullableString(value: unknown) {
  return typeof value === "string" || value === null;
}

function isProductRow(value: unknown): value is ProductRow {
  return isRecord(value) &&
    typeof value.product_id === "string" &&
    isNullableString(value.description) &&
    isNullableString(value.unit) &&
    isNullableString(value.current_price);
}

function isEmployeeRow(value: unknown): value is EmployeeRow {
  return isRecord(value) &&
    typeof value.employee_number === "string" &&
    typeof value.last_name === "string" &&
    typeof value.first_name === "string" &&
    typeof value.gender === "string" &&
    isNullableString(value.birth_date) &&
    typeof value.hire_date === "string" &&
    isNullableString(value.separation_date) &&
    (value.status === "Active" || value.status === "Inactive");
}

function isEmployeeOption(value: unknown): value is EmployeeOption {
  return isRecord(value) &&
    typeof value.employee_number === "string" &&
    typeof value.first_name === "string" &&
    typeof value.last_name === "string" &&
    typeof value.label === "string";
}

function isHistoryRow(value: unknown): value is HistoryRow {
  return isRecord(value) &&
    typeof value.employee_number === "string" &&
    typeof value.employee_name === "string" &&
    typeof value.job_code === "string" &&
    typeof value.job_title === "string" &&
    isNullableString(value.department_code) &&
    typeof value.department_name === "string" &&
    typeof value.effective_date === "string" &&
    isNullableString(value.salary) &&
    (value.status === "Active" || value.status === "Inactive") &&
    typeof value.stamp === "string";
}

function isTopCustomerRow(value: unknown): value is TopCustomerRow {
  return isRecord(value) &&
    Number.isInteger(value.rank) &&
    typeof value.cust_no === "string" &&
    typeof value.customer_name === "string" &&
    typeof value.total_sales === "string";
}

function isTopProductRow(value: unknown): value is TopProductRow {
  return isRecord(value) &&
    Number.isInteger(value.rank) &&
    typeof value.prod_code === "string" &&
    isNullableString(value.description) &&
    typeof value.qty_sold === "string" &&
    typeof value.sales_amount === "string";
}

function isTopSaleRow(value: unknown): value is TopSaleRow {
  return isRecord(value) &&
    Number.isInteger(value.rank) &&
    typeof value.trans_no === "string" &&
    typeof value.date === "string" &&
    isNullableString(value.customer) &&
    isNullableString(value.employee) &&
    typeof value.total === "string";
}

function isReportData(report: ReportSlug, value: unknown): value is ReportData {
  if (!isRecord(value)) return false;
  if (report === "top-customers") {
    return Array.isArray(value.customers) &&
      value.customers.every(isTopCustomerRow);
  }
  if (report === "top-products") {
    return Array.isArray(value.top_products) &&
      value.top_products.every(isTopProductRow);
  }
  if (report === "top-sales") {
    return Array.isArray(value.top_sales) &&
      value.top_sales.every(isTopSaleRow);
  }
  if (report === "product-master-list") {
    return Array.isArray(value.products) && value.products.every(isProductRow);
  }
  if (report === "active-employees" || report === "all-employees") {
    return Array.isArray(value.employees) && value.employees.every(isEmployeeRow);
  }
  return Array.isArray(value.employees) &&
    value.employees.every(isEmployeeOption) &&
    (value.records === null ||
      (Array.isArray(value.records) && value.records.every(isHistoryRow)));
}

function display(value: string | null) {
  return value === null || value === "" ? "—" : value;
}

function formatSalary(value: string | null) {
  if (value === null) return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : value;
}

function ReportActions() {
  function printReport() {
    window.print();
  }

  return (
    <div className="report-actions" aria-label="Report actions">
      <button type="button" className="report-button report-button-secondary" onClick={printReport}>
        Print
      </button>
      <button type="button" className="report-button" onClick={printReport}>
        Save as PDF
      </button>
    </div>
  );
}

export function ReportViewer({ report }: { report: ReportSlug }) {
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [data, setData] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [topN, setTopN] = useState(String(TOP_REPORT_DEFAULT_N));

  useEffect(() => {
    const controller = new AbortController();

    const params = new URLSearchParams();
    if (report === "employee-job-history" && selectedEmployee) {
      params.set("employee_number", selectedEmployee);
    }

    async function loadReport() {
      setLoading(true);
      setError("");
      setData(null);
      try {
        if (isTopReport(report)) {
          const validation = validateTopReportFilters({
            from: fromDate,
            to: toDate,
            topN,
          });
          if (!validation.filters) {
            setError(validation.error ?? "Enter valid report filters.");
            return;
          }
          if (validation.filters.from) {
            params.set("from", validation.filters.from);
          }
          if (validation.filters.to) {
            params.set("to", validation.filters.to);
          }
          params.set("topN", String(validation.filters.topN));
        }
        const query = params.size ? `?${params.toString()}` : "";
        const response = await fetch(`/api/reports/${report}${query}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const body: unknown = await response.json();
        if (!response.ok) {
          const message = isRecord(body) && typeof body.error === "string"
            ? body.error
            : "Unable to load this report.";
          throw new Error(message);
        }
        if (!isReportData(report, body)) {
          throw new Error("The report returned an invalid response.");
        }
        setData(body);
      } catch (requestError) {
        if (controller.signal.aborted) return;
        setError(
          requestError instanceof Error
            ? requestError.message
            : "Unable to load this report. Please try again."
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadReport();
    return () => controller.abort();
  }, [report, selectedEmployee, fromDate, toDate, topN]);

  const employees = data?.employees ?? [];
  const employeeOptions = report === "employee-job-history"
    ? employees as EmployeeOption[]
    : [];
  const employeeRows = report !== "employee-job-history"
    ? employees as EmployeeRow[]
    : [];
  const historyRows = data?.records ?? [];
  const isHistory = report === "employee-job-history";
  const topFilterValidation = isTopReport(report)
    ? validateTopReportFilters({ from: fromDate, to: toDate, topN })
    : null;
  const topCustomers = data?.customers ?? [];
  const topProducts = data?.top_products ?? [];
  const topSales = data?.top_sales ?? [];
  const hasNoRows =
    report === "top-customers"
      ? topCustomers.length === 0
      : report === "top-products"
        ? topProducts.length === 0
        : report === "top-sales"
          ? topSales.length === 0
          : report === "product-master-list"
      ? data?.products?.length === 0
      : isHistory
        ? Boolean(selectedEmployee && data?.records?.length === 0)
        : data?.employees?.length === 0;
  const topReportReady =
    isTopReport(report) &&
    data !== null &&
    !loading &&
    !error;

  return (
    <section className="report-paper" aria-labelledby="report-title">
      <div className="report-heading">
        <div>
          <h2 id="report-title">{REPORT_TITLES[report]}</h2>
          {report === "active-employees" && (
            <p className="report-description">
              Employees with no separation date.
            </p>
          )}
        </div>
        <ReportActions />
      </div>

      {isHistory && (
        <div className="report-filter">
          <label htmlFor="report-employee">Employee</label>
          <select
            id="report-employee"
            value={selectedEmployee}
            onChange={(event) => setSelectedEmployee(event.target.value)}
            disabled={loading && employeeOptions.length === 0}
          >
            <option value="">Select an employee</option>
            {employeeOptions.map((employee) => (
              <option
                key={employee.employee_number}
                value={employee.employee_number}
              >
                {employee.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {isTopReport(report) && (
        <>
          <div className="report-filter report-top-filter">
            <div className="report-filter-field">
              <label htmlFor="report-from-date">From date</label>
              <input
                id="report-from-date"
                type="date"
                value={fromDate}
                onChange={(event) => setFromDate(event.target.value)}
              />
            </div>
            <div className="report-filter-field">
              <label htmlFor="report-to-date">To date</label>
              <input
                id="report-to-date"
                type="date"
                value={toDate}
                onChange={(event) => setToDate(event.target.value)}
              />
            </div>
            <div className="report-filter-field">
              <label htmlFor="report-top-n">Top N</label>
              <input
                id="report-top-n"
                type="number"
                min="1"
                max={TOP_REPORT_MAX_N}
                step="1"
                value={topN}
                onChange={(event) => setTopN(event.target.value)}
              />
            </div>
          </div>
          {topFilterValidation?.filters && (
            <p className="report-parameters">
              From {topFilterValidation.filters.from
                ? formatReportDate(topFilterValidation.filters.from)
                : "Any date"} to{" "}
              {topFilterValidation.filters.to
                ? formatReportDate(topFilterValidation.filters.to)
                : "Any date"} | Top {topFilterValidation.filters.topN}
            </p>
          )}
        </>
      )}

      {loading ? (
        <p className="report-message" role="status">Loading report…</p>
      ) : error ? (
        <p className="report-message report-error" role="alert">{error}</p>
      ) : hasNoRows && !topReportReady ? (
        <p className="report-message">No records found.</p>
      ) : isHistory && !selectedEmployee ? (
        <p className="report-message">Select an employee to view job history.</p>
      ) : (
        <div className="report-table-wrap">
          {topReportReady && hasNoRows && (
            <p className="report-message" role="status">No records found.</p>
          )}
          <table className="report-table">
            {report === "product-master-list" ? (
              <>
                <thead>
                  <tr>
                    <th scope="col">Prod Code</th>
                    <th scope="col">Description</th>
                    <th scope="col">Unit</th>
                    <th scope="col">Current Price</th>
                  </tr>
                </thead>
                <tbody>
                  {(data?.products ?? []).map((product) => (
                    <tr key={product.product_id}>
                      <td>{product.product_id}</td>
                      <td>{display(product.description)}</td>
                      <td>{display(product.unit)}</td>
                      <td>{formatProductPrice(product.current_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : report === "active-employees" || report === "all-employees" ? (
              <>
                <thead>
                  <tr>
                    <th scope="col">Emp No</th>
                    <th scope="col">Last Name</th>
                    <th scope="col">First Name</th>
                    <th scope="col">Gender</th>
                    <th scope="col">Birth Date</th>
                    <th scope="col">Hire Date</th>
                    {report === "all-employees" && (
                      <>
                        <th scope="col">Sep Date</th>
                        <th scope="col">Status</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {employeeRows.map((employee) => (
                    <tr key={employee.employee_number}>
                      <td>{employee.employee_number}</td>
                      <td>{display(employee.last_name)}</td>
                      <td>{display(employee.first_name)}</td>
                      <td>{display(employee.gender)}</td>
                      <td>{formatReportDate(employee.birth_date)}</td>
                      <td>{formatReportDate(employee.hire_date)}</td>
                      {report === "all-employees" && (
                        <>
                          <td>{formatReportDate(employee.separation_date)}</td>
                          <td>{employee.status}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </>
            ) : report === "top-customers" ? (
              <>
                <thead>
                  <tr>
                    {TOP_REPORT_COLUMNS[report].map((column) => (
                      <th scope="col" key={column}>{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {topCustomers.map((row) => (
                    <tr key={row.cust_no}>
                      <td className="report-numeric">{row.rank}</td>
                      <td>{row.cust_no}</td>
                      <td>{row.customer_name}</td>
                      <td className="report-numeric">{formatProductPrice(row.total_sales)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : report === "top-products" ? (
              <>
                <thead>
                  <tr>
                    {TOP_REPORT_COLUMNS[report].map((column) => (
                      <th scope="col" key={column}>{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {topProducts.map((row) => (
                    <tr key={row.prod_code}>
                      <td className="report-numeric">{row.rank}</td>
                      <td>{row.prod_code}</td>
                      <td>{display(row.description)}</td>
                      <td className="report-numeric">{row.qty_sold}</td>
                      <td className="report-numeric">{formatProductPrice(row.sales_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : report === "top-sales" ? (
              <>
                <thead>
                  <tr>
                    {TOP_REPORT_COLUMNS[report].map((column) => (
                      <th scope="col" key={column}>{column}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {topSales.map((row) => (
                    <tr key={row.trans_no}>
                      <td className="report-numeric">{row.rank}</td>
                      <td>{row.trans_no}</td>
                      <td>{formatReportDate(row.date)}</td>
                      <td>{display(row.customer)}</td>
                      <td>{display(row.employee)}</td>
                      <td className="report-numeric">{formatProductPrice(row.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            ) : (
              <>
                <thead>
                  <tr>
                    <th scope="col">Employee ID</th>
                    <th scope="col">Employee Name</th>
                    <th scope="col">Job Title</th>
                    <th scope="col">Department</th>
                    <th scope="col">Effective Date</th>
                    <th scope="col">Salary</th>
                    <th scope="col">History Status</th>
                    <th scope="col">Record Stamp</th>
                  </tr>
                </thead>
                <tbody>
                  {historyRows.map((record, index) => (
                    <tr
                      key={`${record.employee_number}-${record.effective_date}-${record.job_code}-${index}`}
                    >
                      <td>{record.employee_number}</td>
                      <td>{display(record.employee_name)}</td>
                      <td>{display(record.job_title)}</td>
                      <td>{display(record.department_name)}</td>
                      <td>{formatReportDate(record.effective_date)}</td>
                      <td>{formatSalary(record.salary)}</td>
                      <td>{record.status}</td>
                      <td>{display(record.stamp)}</td>
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
        </div>
      )}
    </section>
  );
}
