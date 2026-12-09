"use client";

import { useEffect, useState } from "react";
import { formatReportDate } from "@/lib/reports-data.mjs";
import { formatProductPrice } from "@/lib/product-list";

type ReportSlug =
  | "product-master-list"
  | "active-employees"
  | "all-employees"
  | "employee-job-history";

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

type ReportData = {
  products?: ProductRow[];
  employees?: EmployeeRow[] | EmployeeOption[];
  records?: HistoryRow[] | null;
};

const REPORT_TITLES: Record<ReportSlug, string> = {
  "product-master-list": "Product Master List",
  "active-employees": "Active Employees",
  "all-employees": "All Employees",
  "employee-job-history": "Employee Job History",
};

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

function isReportData(report: ReportSlug, value: unknown): value is ReportData {
  if (!isRecord(value)) return false;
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
  }, [report, selectedEmployee]);

  const employees = data?.employees ?? [];
  const employeeOptions = report === "employee-job-history"
    ? employees as EmployeeOption[]
    : [];
  const employeeRows = report !== "employee-job-history"
    ? employees as EmployeeRow[]
    : [];
  const historyRows = data?.records ?? [];
  const isHistory = report === "employee-job-history";
  const hasNoRows =
    report === "product-master-list"
      ? data?.products?.length === 0
      : isHistory
        ? Boolean(selectedEmployee && data?.records?.length === 0)
        : data?.employees?.length === 0;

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

      {loading ? (
        <p className="report-message" role="status">Loading report…</p>
      ) : error ? (
        <p className="report-message report-error" role="alert">{error}</p>
      ) : hasNoRows ? (
        <p className="report-message">No records found.</p>
      ) : isHistory && !selectedEmployee ? (
        <p className="report-message">Select an employee to view job history.</p>
      ) : (
        <div className="report-table-wrap">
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
