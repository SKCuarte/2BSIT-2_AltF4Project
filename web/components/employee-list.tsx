"use client";

import { useEffect, useState } from "react";

type EmployeeRole = "User" | "Admin" | "Superadmin";
type StatusFilter = "active" | "inactive" | "all";
type Employee = {
  employee_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  birthdate: string;
  hire_date: string;
  sep_date: string;
  status?: "Active" | "Inactive";
  stamp?: string;
};
type EmployeeCounts = { active: number; inactive: number; all: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isEmployeeResponse(
  value: unknown,
  includeAdministrativeFields: boolean
): value is { employees: Employee[]; counts?: EmployeeCounts } {
  return isRecord(value) &&
    Array.isArray(value.employees) &&
    value.employees.every((employee) =>
      isRecord(employee) &&
      typeof employee.employee_number === "string" &&
      typeof employee.first_name === "string" &&
      typeof employee.last_name === "string" &&
      typeof employee.gender === "string" &&
      typeof employee.birthdate === "string" &&
      typeof employee.hire_date === "string" &&
      typeof employee.sep_date === "string" &&
      (includeAdministrativeFields
        ? (employee.status === "Active" || employee.status === "Inactive") &&
          typeof employee.stamp === "string"
        : !("status" in employee) && !("stamp" in employee))
    ) &&
    (includeAdministrativeFields
      ? isRecord(value.counts) &&
        typeof value.counts.active === "number" &&
        typeof value.counts.inactive === "number" &&
        typeof value.counts.all === "number"
      : value.counts === undefined);
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

export function EmployeeList({ role }: { role: EmployeeRole }) {
  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [counts, setCounts] = useState<EmployeeCounts>({
    active: 0,
    inactive: 0,
    all: 0,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadEmployees() {
      setLoading(true);
      setErrorMessage("");
      const params = new URLSearchParams({
        deletion: canViewAdministrativeFields ? statusFilter : "active",
        search,
      });

      try {
        const response = await fetch(`/api/employees?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result: unknown = await response.json();
        if (!active || controller.signal.aborted) return;
        if (!response.ok) {
          setEmployees([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage(
            response.status === 403
              ? "You do not have access to these employee records."
              : response.status === 401
                ? "Sign in to view employees."
                : isErrorResponse(result)
                  ? result.error
                  : "Unable to load employees. Please try again."
          );
          return;
        }
        if (!isEmployeeResponse(result, canViewAdministrativeFields)) {
          setEmployees([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage(
            "The employee list response was invalid. Please try again."
          );
          return;
        }

        setEmployees(result.employees);
        if (result.counts) setCounts(result.counts);
      } catch {
        if (active && !controller.signal.aborted) {
          setEmployees([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage(
            "Unable to load employees. Please check your connection."
          );
        }
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    }

    void loadEmployees();
    return () => {
      active = false;
      controller.abort();
    };
  }, [canViewAdministrativeFields, search, statusFilter]);

  function clearFilters() {
    setSearch("");
    setStatusFilter("active");
  }

  const hasActiveFilters = search.trim().length > 0 ||
    (canViewAdministrativeFields && statusFilter !== "active");

  return (
    <section aria-labelledby="employee-list-heading" className="customer-list">
      <div className="um-directory-heading">
        <h2 id="employee-list-heading">Employee Management</h2>
        <div className="um-customer-filter-actions">
          {canViewAdministrativeFields && (
            <div
              aria-label="Filter employees by status"
              className="um-customer-tabs"
              role="group"
            >
              {(["active", "inactive", "all"] as const).map((filter) => (
                <button
                  aria-pressed={statusFilter === filter}
                  className={`um-customer-tab${
                    statusFilter === filter ? " um-customer-tab-active" : ""
                  }`}
                  key={filter}
                  onClick={() => setStatusFilter(filter)}
                  type="button"
                >
                  {filter === "all"
                    ? "All"
                    : filter[0].toUpperCase() + filter.slice(1)}{" "}
                  ({counts[filter]})
                </button>
              ))}
            </div>
          )}
          <label className="um-customer-search">
            <span className="sr-only">
              Search employees by employee number, first name, or last name
            </span>
            <input
              aria-label="Search employees by employee number, first name, or last name"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search employees..."
              type="search"
              value={search}
            />
          </label>
        </div>
      </div>

      {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}

      {loading ? (
        <div className="um-customer-empty" role="status">
          Loading employees…
        </div>
      ) : errorMessage ? (
        <div className="um-customer-empty" role="status">
          Employee list unavailable.
        </div>
      ) : employees.length === 0 ? (
        <div className="um-customer-empty">
          <h3>No employees found</h3>
          <p>
            {hasActiveFilters
              ? "Try a different search or status filter."
              : "There are no employees to display."}
          </p>
          {hasActiveFilters && (
            <button
              className="um-customer-clear"
              onClick={clearFilters}
              type="button"
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <div className="um-table-wrap">
          <table className="um-table">
            <thead>
              <tr>
                <th scope="col">Emp No</th>
                <th scope="col">Last Name</th>
                <th scope="col">First Name</th>
                <th scope="col">Gender</th>
                <th scope="col">Birth Date</th>
                <th scope="col">Hire Date</th>
                <th scope="col">Sep Date</th>
                {canViewAdministrativeFields && (
                  <>
                    <th scope="col">Status</th>
                    <th scope="col">Stamp</th>
                  </>
                )}
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {employees.map((employee) => (
                <tr key={employee.employee_number}>
                  <td><code>{employee.employee_number}</code></td>
                  <td>{employee.last_name || "—"}</td>
                  <td>{employee.first_name || "—"}</td>
                  <td>{employee.gender || "—"}</td>
                  <td>{employee.birthdate || "—"}</td>
                  <td>{employee.hire_date || "—"}</td>
                  <td>{employee.sep_date || "—"}</td>
                  {canViewAdministrativeFields && (
                    <>
                      <td>
                        <span
                          className={`um-status um-status-${employee.status?.toLowerCase()}`}
                        >
                          <span
                            aria-hidden="true"
                            className="um-status-dot"
                          />
                          {employee.status}
                        </span>
                      </td>
                      <td>{employee.stamp || "—"}</td>
                    </>
                  )}
                  <td />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
