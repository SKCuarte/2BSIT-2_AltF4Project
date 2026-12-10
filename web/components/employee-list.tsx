
"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { JobHistoryList } from "@/components/job-history-list";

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
  is_deleted?: boolean;
};
type EmployeeCounts = { active: number; inactive: number; all: number };
type EmployeeForm = {
  mode: "create" | "edit";
  original_employee_number: string | null;
  employee_number: string;
  first_name: string;
  last_name: string;
  gender: string;
  birthdate: string;
  hire_date: string;
  sep_date: string;
};
type EmployeeFormField = Exclude<keyof EmployeeForm, "mode" | "original_employee_number">;
type EmployeeFieldErrors = Partial<Record<EmployeeFormField, string>>;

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
          typeof employee.stamp === "string" &&
          typeof employee.is_deleted === "boolean"
        : !("status" in employee) &&
          !("stamp" in employee) &&
          !("is_deleted" in employee))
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

function isFieldErrorResponse(
  value: unknown
): value is { fieldErrors: EmployeeFieldErrors } {
  return isRecord(value) && isRecord(value.fieldErrors) &&
    Object.values(value.fieldErrors).every(
      (error) => typeof error === "string"
    );
}

function isEmployeeMutationResponse(
  value: unknown
): value is { employee_number: string } {
  return isRecord(value) && typeof value.employee_number === "string";
}

export function EmployeeList({
  role,
  canAddEmployee,
  canEditEmployee,
  canDeleteEmployee,
  canRestoreEmployee,
  canViewJobHistory = false,
  canAddJobHistory = false,
  canEditJobHistory = false,
  canDeleteJobHistory = false,
  canRestoreJobHistory = false,
}: {
  role: EmployeeRole;
  canAddEmployee: boolean;
  canEditEmployee: boolean;
  canDeleteEmployee: boolean;
  canRestoreEmployee: boolean;
  canViewJobHistory?: boolean;
  canAddJobHistory?: boolean;
  canEditJobHistory?: boolean;
  canDeleteJobHistory?: boolean;
  canRestoreJobHistory?: boolean;
}) {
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
  const [form, setForm] = useState<EmployeeForm | null>(null);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<EmployeeFieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [actionError, setActionError] = useState("");
  const [transitioningEmployeeNumber, setTransitioningEmployeeNumber] =
    useState<string | null>(null);
  const [historyEmployee, setHistoryEmployee] = useState<Employee | null>(null);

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
  }, [canViewAdministrativeFields, refreshVersion, search, statusFilter]);

  function openCreateForm() {
    setForm({
      mode: "create",
      original_employee_number: null,
      employee_number: "",
      first_name: "",
      last_name: "",
      gender: "",
      birthdate: "",
      hire_date: "",
      sep_date: "",
    });
    setFieldErrors({});
    setFormError("");
    setActionError("");
    setSuccessMessage("");
  }

  function openEditForm(employee: Employee) {
    setForm({
      mode: "edit",
      original_employee_number: employee.employee_number,
      employee_number: employee.employee_number,
      first_name: employee.first_name,
      last_name: employee.last_name,
      gender: employee.gender,
      birthdate: employee.birthdate,
      hire_date: employee.hire_date,
      sep_date: employee.sep_date,
    });
    setFieldErrors({});
    setFormError("");
    setActionError("");
    setSuccessMessage("");
  }

  function closeForm() {
    setForm(null);
    setFieldErrors({});
    setFormError("");
  }

  async function saveEmployee(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving) return;

    setSaving(true);
    setFieldErrors({});
    setFormError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        form.mode === "create"
          ? "/api/employees"
          : `/api/employees/${encodeURIComponent(
              form.original_employee_number ?? ""
            )}`,
        {
          method: form.mode === "create" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            employee_number: form.employee_number,
            first_name: form.first_name,
            last_name: form.last_name,
            gender: form.gender,
            birthdate: form.birthdate,
            hire_date: form.hire_date,
            sep_date: form.sep_date,
          }),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        setFieldErrors(isFieldErrorResponse(result) ? result.fieldErrors : {});
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this employee. Please try again."
        );
        return;
      }
      if (
        !isEmployeeMutationResponse(result) ||
        result.employee_number !== form.employee_number.trim()
      ) {
        setFormError(
          "The saved employee response was invalid. Refresh the list and try again."
        );
        return;
      }

      setForm(null);
      setFieldErrors({});
      setSuccessMessage(
        form.mode === "create" ? "Employee added." : "Employee changes saved."
      );
      if (form.mode === "create") setStatusFilter("active");
      setRefreshVersion((current) => current + 1);
    } catch {
      setFormError(
        "Unable to save this employee. Please check your connection and try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function transitionEmployee(
    employee: Employee,
    action: "delete" | "restore"
  ) {
    if (transitioningEmployeeNumber || form || saving) return;
    if (!window.confirm(
      action === "delete"
        ? `Delete ${employee.first_name} ${employee.last_name}? Active Job History or Sales records may prevent this change.`
        : `Restore ${employee.first_name} ${employee.last_name} to the active employee list?`
    )) {
      return;
    }

    setTransitioningEmployeeNumber(employee.employee_number);
    setActionError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/employees/${encodeURIComponent(employee.employee_number)}`,
        {
          method: action === "delete" ? "DELETE" : "PATCH",
          ...(action === "restore"
            ? {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ is_deleted: false }),
              }
            : {}),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        setActionError(
          isErrorResponse(result)
            ? result.error
            : `Unable to ${action} this employee. Please try again.`
        );
        return;
      }
      if (
        !isEmployeeMutationResponse(result) ||
        result.employee_number !== employee.employee_number
      ) {
        setActionError(
          "The employee response was invalid. Refresh the list and try again."
        );
        return;
      }

      setSuccessMessage(
        action === "delete" ? "Employee deleted." : "Employee restored."
      );
      setRefreshVersion((current) => current + 1);
    } catch {
      setActionError(
        `Unable to ${action} this employee. Please check your connection and try again.`
      );
    } finally {
      setTransitioningEmployeeNumber(null);
    }
  }

  function clearFilters() {
    setSearch("");
    setStatusFilter("active");
  }

  const hasActiveFilters = search.trim().length > 0 ||
    (canViewAdministrativeFields && statusFilter !== "active");

  if (historyEmployee) {
    return (
      <section>
        <button
          className="um-customer-back"
          onClick={() => setHistoryEmployee(null)}
          type="button"
        >
          <span aria-hidden="true">←</span>
          Back to Employees
        </button>
        <JobHistoryList
          key={historyEmployee.employee_number}
          employee={historyEmployee}
          role={role}
          canViewJobHistory={canViewJobHistory}
          canAddJobHistory={canAddJobHistory}
          canEditJobHistory={canEditJobHistory}
          canDeleteJobHistory={canDeleteJobHistory}
          canRestoreJobHistory={canRestoreJobHistory}
        />
      </section>
    );
  }

  return (
    <section
      aria-labelledby={form ? "employee-form-heading" : "employee-list-heading"}
      className={`customer-list${form ? " customer-list-form-open" : ""}`}
    >
      {form && (
        <>
          <button className="um-customer-back" onClick={closeForm} type="button">
            <span aria-hidden="true">←</span>
            Back to employee list
          </button>
          <form
            aria-labelledby="employee-form-heading"
            className="um-customer-form-panel"
            onSubmit={saveEmployee}
          >
            <div className="um-customer-form-heading">
              <h3 id="employee-form-heading">
                {form.mode === "create" ? "Add Employee" : "Edit Employee"}
              </h3>
            </div>
            {formError && (
              <p className="um-customer-form-error" role="alert">
                {formError}
              </p>
            )}
            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Employee Number <span aria-hidden="true">*</span></span>
                <input
                  autoFocus={form.mode === "create"}
                  aria-invalid={Boolean(fieldErrors.employee_number)}
                  maxLength={5}
                  readOnly={form.mode === "edit"}
                  onChange={(event) =>
                    setForm({ ...form, employee_number: event.target.value })
                  }
                  placeholder="Employee Number"
                  required
                  value={form.employee_number}
                />
                {fieldErrors.employee_number && (
                  <span className="um-customer-field-error">
                    {fieldErrors.employee_number}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>First Name</span>
                <input
                  aria-invalid={Boolean(fieldErrors.first_name)}
                  maxLength={15}
                  onChange={(event) =>
                    setForm({ ...form, first_name: event.target.value })
                  }
                  placeholder="First Name"
                  value={form.first_name}
                />
                {fieldErrors.first_name && (
                  <span className="um-customer-field-error">
                    {fieldErrors.first_name}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Last Name</span>
                <input
                  aria-invalid={Boolean(fieldErrors.last_name)}
                  maxLength={15}
                  onChange={(event) =>
                    setForm({ ...form, last_name: event.target.value })
                  }
                  placeholder="Last Name"
                  value={form.last_name}
                />
                {fieldErrors.last_name && (
                  <span className="um-customer-field-error">
                    {fieldErrors.last_name}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Gender</span>
                <select
                  aria-invalid={Boolean(fieldErrors.gender)}
                  onChange={(event) =>
                    setForm({ ...form, gender: event.target.value })
                  }
                  value={form.gender}
                >
                  <option value="">Select gender</option>
                  <option value="F">Female</option>
                  <option value="M">Male</option>
                </select>
                {fieldErrors.gender && (
                  <span className="um-customer-field-error">
                    {fieldErrors.gender}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Birth Date</span>
                <input
                  aria-invalid={Boolean(fieldErrors.birthdate)}
                  onChange={(event) =>
                    setForm({ ...form, birthdate: event.target.value })
                  }
                  type="date"
                  value={form.birthdate}
                />
                {fieldErrors.birthdate && (
                  <span className="um-customer-field-error">
                    {fieldErrors.birthdate}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Hire Date <span aria-hidden="true">*</span></span>
                <input
                  aria-invalid={Boolean(fieldErrors.hire_date)}
                  onChange={(event) =>
                    setForm({ ...form, hire_date: event.target.value })
                  }
                  required
                  type="date"
                  value={form.hire_date}
                />
                {fieldErrors.hire_date && (
                  <span className="um-customer-field-error">
                    {fieldErrors.hire_date}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Separation Date</span>
                <input
                  aria-invalid={Boolean(fieldErrors.sep_date)}
                  onChange={(event) =>
                    setForm({ ...form, sep_date: event.target.value })
                  }
                  type="date"
                  value={form.sep_date}
                />
                {fieldErrors.sep_date && (
                  <span className="um-customer-field-error">
                    {fieldErrors.sep_date}
                  </span>
                )}
              </label>
            </div>
            <div className="um-customer-form-footer">
              <button
                className="um-customer-form-submit"
                disabled={saving}
                type="submit"
              >
                {saving
                  ? "Saving..."
                  : form.mode === "create"
                    ? "Save"
                    : "Save Changes"}
              </button>
              <button
                className="um-customer-form-cancel"
                disabled={saving}
                onClick={closeForm}
                type="button"
              >
                Cancel
              </button>
            </div>
          </form>
        </>
      )}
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
          {canAddEmployee && (
            <button
              className="um-customer-add"
              onClick={openCreateForm}
              type="button"
            >
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Employee
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <p className="um-customer-success" role="status">{successMessage}</p>
      )}
      {actionError && (
        <p className="um-customer-form-error" role="alert">{actionError}</p>
      )}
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
                  <td>
                    <div className="um-actions">
                      <Link
                        className="um-action um-action-edit"
                        href={`/dashboard/employees/${encodeURIComponent(employee.employee_number)}`}
                      >
                        Profile
                      </Link>
                      {(canViewJobHistory || canAddJobHistory) && (
                        <button
                          className="um-action um-action-edit"
                          disabled={
                            form !== null ||
                            saving ||
                            transitioningEmployeeNumber !== null
                          }
                          onClick={() => setHistoryEmployee(employee)}
                          type="button"
                        >
                          History
                        </button>
                      )}
                      {canEditEmployee &&
                        (!canViewAdministrativeFields ||
                          employee.status === "Active") &&
                        transitioningEmployeeNumber !==
                          employee.employee_number && (
                          <button
                            className="um-action um-action-edit"
                            onClick={() => openEditForm(employee)}
                            type="button"
                          >
                            Edit
                          </button>
                        )}
                      {canDeleteEmployee &&
                        (!canViewAdministrativeFields ||
                          employee.status === "Active") && (
                          <button
                            className="um-action um-action-delete"
                            disabled={
                              transitioningEmployeeNumber !== null ||
                              form !== null ||
                              saving
                            }
                            onClick={() =>
                              void transitionEmployee(employee, "delete")
                            }
                            type="button"
                          >
                            {transitioningEmployeeNumber ===
                            employee.employee_number
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        )}
                      {canRestoreEmployee &&
                        canViewAdministrativeFields &&
                        employee.status === "Inactive" &&
                        employee.is_deleted === true && (
                          <button
                            className="um-action um-action-restore"
                            disabled={
                              transitioningEmployeeNumber !== null ||
                              form !== null ||
                              saving
                            }
                            onClick={() =>
                              void transitionEmployee(employee, "restore")
                            }
                            type="button"
                          >
                            {transitioningEmployeeNumber ===
                            employee.employee_number
                              ? "Restoring..."
                              : "Restore"}
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
