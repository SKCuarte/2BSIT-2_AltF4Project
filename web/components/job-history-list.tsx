"use client";

import { useEffect, useState, type FormEvent } from "react";

type JobHistoryRole = "User" | "Admin" | "Superadmin";
type StatusFilter = "active" | "inactive" | "all";
type Employee = {
  employee_number: string;
  first_name: string;
  last_name: string;
  status?: "Active" | "Inactive";
  is_deleted?: boolean;
};
type JobHistoryRecord = {
  employee_number: string;
  job_code: string;
  job: string;
  department_code: string | null;
  department: string;
  effective_date: string;
  salary: string | null;
  status: "Active" | "Inactive";
  stamp: string;
  is_deleted?: boolean;
};
type JobHistoryForm = {
  mode: "add" | "edit";
  original_job_code: string | null;
  original_effective_date: string | null;
  job_code: string;
  department_code: string;
  effective_date: string;
  salary: string;
};
type JobOption = { job_code: string; description: string };
type DepartmentOption = { department_code: string; name: string };
type HistoryCounts = { active: number; inactive?: number; all?: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

function isHistoryRecord(
  value: unknown,
  includeAdministrativeFields: boolean
): value is JobHistoryRecord {
  return isRecord(value) &&
    typeof value.employee_number === "string" &&
    typeof value.job_code === "string" &&
    typeof value.job === "string" &&
    (typeof value.department_code === "string" ||
      value.department_code === null) &&
    typeof value.department === "string" &&
    typeof value.effective_date === "string" &&
    (typeof value.salary === "string" || value.salary === null) &&
    (value.status === "Active" || value.status === "Inactive") &&
    typeof value.stamp === "string" &&
    (includeAdministrativeFields
      ? typeof value.is_deleted === "boolean" &&
        value.is_deleted === (value.status === "Inactive")
      : !("is_deleted" in value) && value.status === "Active");
}

function isHistoryResponse(
  value: unknown,
  includeAdministrativeFields: boolean
): value is {
  records: JobHistoryRecord[];
  current_assignment: JobHistoryRecord | null;
  counts: HistoryCounts;
} {
  return isRecord(value) &&
    Array.isArray(value.records) &&
    value.records.every((record) =>
      isHistoryRecord(record, includeAdministrativeFields)
    ) &&
    (value.current_assignment === null ||
      isHistoryRecord(value.current_assignment, includeAdministrativeFields)) &&
    isRecord(value.counts) &&
    typeof value.counts.active === "number" &&
    (includeAdministrativeFields
      ? typeof value.counts.inactive === "number" &&
        typeof value.counts.all === "number"
      : !("inactive" in value.counts) && !("all" in value.counts));
}

function isOptionsResponse(value: unknown): value is {
  jobs: JobOption[];
  departments: DepartmentOption[];
} {
  return isRecord(value) &&
    Array.isArray(value.jobs) &&
    value.jobs.every((job) =>
      isRecord(job) &&
      typeof job.job_code === "string" &&
      typeof job.description === "string"
    ) &&
    Array.isArray(value.departments) &&
    value.departments.every((department) =>
      isRecord(department) &&
      typeof department.department_code === "string" &&
      typeof department.name === "string"
    );
}

function isTransitionResponse(value: unknown): value is {
  employee_number: string;
  job_code: string;
  effective_date: string;
} {
  return isRecord(value) &&
    typeof value.employee_number === "string" &&
    typeof value.job_code === "string" &&
    typeof value.effective_date === "string";
}

function employeeLabel(employee: Employee) {
  const name = [employee.first_name, employee.last_name]
    .filter(Boolean)
    .join(" ");
  return name
    ? `${employee.employee_number} · ${name}`
    : employee.employee_number;
}

function employeeIsActive(employee: Employee | undefined) {
  return Boolean(
    employee &&
      (employee.status === undefined ||
        (employee.status === "Active" && employee.is_deleted === false))
  );
}

function displaySalary(value: string | null) {
  if (value === null || value.trim() === "") return "—";
  const amount = Number(value);
  return Number.isFinite(amount)
    ? amount.toLocaleString("en-PH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })
    : value;
}

function recordKey(record: JobHistoryRecord) {
  return [
    record.employee_number,
    record.job_code,
    record.effective_date,
  ].join("|");
}

export function JobHistoryList({
  employee,
  role,
  canViewJobHistory,
  canAddJobHistory,
  canEditJobHistory,
  canDeleteJobHistory,
  canRestoreJobHistory,
  readOnly = false,
}: {
  employee: Employee;
  role: JobHistoryRole;
  canViewJobHistory: boolean;
  canAddJobHistory: boolean;
  canEditJobHistory: boolean;
  canDeleteJobHistory: boolean;
  canRestoreJobHistory: boolean;
  readOnly?: boolean;
}) {
  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";
  const selectedEmployee = employee.employee_number;
  const [records, setRecords] = useState<JobHistoryRecord[]>([]);
  const [currentAssignment, setCurrentAssignment] =
    useState<JobHistoryRecord | null>(null);
  const [counts, setCounts] = useState<HistoryCounts>({
    active: 0,
    inactive: 0,
    all: 0,
  });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [form, setForm] = useState<JobHistoryForm | null>(null);
  const [options, setOptions] = useState<{
    jobs: JobOption[];
    departments: DepartmentOption[];
  } | null>(null);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [transitioningKey, setTransitioningKey] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const selectedEmployeeRow = employee;
  const today = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    if (!selectedEmployee || !canViewJobHistory) {
      return () => {
        active = false;
        controller.abort();
      };
    }

    async function loadHistory() {
      setHistoryLoading(true);
      setHistoryError("");
      const params = new URLSearchParams({
        employee_number: selectedEmployee,
        deletion: canViewAdministrativeFields ? statusFilter : "active",
      });
      try {
        const response = await fetch(`/api/job-history?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result: unknown = await response.json();
        if (!active || controller.signal.aborted) return;
        if (!response.ok) {
          setRecords([]);
          setCurrentAssignment(null);
          setHistoryError(
            isErrorResponse(result)
              ? result.error
              : "Unable to load Job History. Please try again."
          );
          return;
        }
        if (!isHistoryResponse(result, canViewAdministrativeFields)) {
          setRecords([]);
          setCurrentAssignment(null);
          setHistoryError("The Job History response was invalid.");
          return;
        }
        setRecords(result.records);
        setCurrentAssignment(result.current_assignment);
        setCounts(result.counts);
      } catch {
        if (active && !controller.signal.aborted) {
          setRecords([]);
          setCurrentAssignment(null);
          setHistoryError("Unable to load Job History. Please check your connection.");
        }
      } finally {
        if (active && !controller.signal.aborted) setHistoryLoading(false);
      }
    }
    void loadHistory();
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    canViewAdministrativeFields,
    canViewJobHistory,
    refreshVersion,
    selectedEmployee,
    statusFilter,
  ]);

  async function loadOptions() {
    try {
      const response = await fetch("/api/job-history/options", {
        cache: "no-store",
      });
      const result: unknown = await response.json();
      if (!response.ok || !isOptionsResponse(result)) {
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to load Job and Department options."
        );
        return false;
      }
      setOptions(result);
      return true;
    } catch {
      setFormError("Unable to load Job History options. Please check your connection.");
      return false;
    }
  }

  async function openAddForm() {
    if (!selectedEmployee || !employeeIsActive(selectedEmployeeRow)) return;
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setForm({
      mode: "add",
      original_job_code: null,
      original_effective_date: null,
      job_code: "",
      department_code: "",
      effective_date: "",
      salary: "",
    });
    setOptions(null);
    await loadOptions();
  }

  async function openEditForm(record: JobHistoryRecord) {
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    setOptions(null);
    setForm({
      mode: "edit",
      original_job_code: record.job_code,
      original_effective_date: record.effective_date,
      job_code: record.job_code,
      department_code: record.department_code ?? "",
      effective_date: record.effective_date,
      salary: record.salary ?? "",
    });
    await loadOptions();
  }

  function closeForm() {
    if (saving) return;
    setForm(null);
    setFormError("");
    setOptions(null);
  }

  async function saveHistory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving || !selectedEmployee) return;
    const salaryValue = Number(form.salary);
    if (
      !form.job_code ||
      !form.department_code ||
      !form.effective_date ||
      !Number.isFinite(salaryValue) ||
      salaryValue < 0 ||
      !/^\d{1,8}(?:\.\d{1,2})?$/.test(form.salary.trim())
    ) {
      setFormError(
        "Employee, Job, Department, Effective Date, and a nonnegative Salary with up to two decimals are required."
      );
      return;
    }

    setSaving(true);
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    const body = {
      job_code: form.job_code,
      department_code: form.department_code,
      effective_date: form.effective_date,
      salary: form.salary,
      ...(form.mode === "add"
        ? { employee_number: selectedEmployee }
        : {}),
    };
    const url = form.mode === "add"
      ? "/api/job-history"
      : `/api/job-history/${encodeURIComponent(selectedEmployee)}/${encodeURIComponent(form.original_job_code ?? "")}/${encodeURIComponent(form.original_effective_date ?? "")}`;
    try {
      const response = await fetch(url, {
        method: form.mode === "add" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save Job History. Please try again."
        );
        return;
      }
      if (!isTransitionResponse(result)) {
        setFormError("The Job History response was invalid. Refresh and try again.");
        return;
      }
      setSuccessMessage(
        form.mode === "add" ? "Job History added." : "Job History changes saved."
      );
      setForm(null);
      setOptions(null);
      setRefreshVersion((current) => current + 1);
    } catch {
      setFormError("Unable to save Job History. Please check your connection.");
    } finally {
      setSaving(false);
    }
  }

  async function transitionHistory(
    record: JobHistoryRecord,
    action: "delete" | "restore"
  ) {
    const key = recordKey(record);
    if (transitioningKey) return;
    if (!window.confirm(
      action === "delete"
        ? `Delete the ${record.job} assignment effective ${record.effective_date}?`
        : `Restore the ${record.job} assignment effective ${record.effective_date}?`
    )) {
      return;
    }

    setTransitioningKey(key);
    setActionError("");
    setSuccessMessage("");
    const url = `/api/job-history/${encodeURIComponent(record.employee_number)}/${encodeURIComponent(record.job_code)}/${encodeURIComponent(record.effective_date)}`;
    try {
      const response = await fetch(url, {
        method: action === "delete" ? "DELETE" : "PATCH",
        ...(action === "restore"
          ? {
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ is_deleted: false }),
            }
          : {}),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setActionError(
          isErrorResponse(result)
            ? result.error
            : `Unable to ${action} Job History. Please try again.`
        );
        return;
      }
      if (!isTransitionResponse(result)) {
        setActionError("The Job History response was invalid. Refresh and try again.");
        return;
      }
      setSuccessMessage(
        action === "delete" ? "Job History deleted." : "Job History restored."
      );
      setRefreshVersion((current) => current + 1);
    } catch {
      setActionError(
        `Unable to ${action} Job History. Please check your connection.`
      );
    } finally {
      setTransitioningKey(null);
    }
  }

  return (
    <section
      aria-labelledby={form ? "job-history-form-heading" : "job-history-heading"}
      className={`customer-list${form ? " customer-list-form-open" : ""}`}
    >
      {form && (
        <>
          <button
            className="um-customer-back"
            onClick={closeForm}
            type="button"
          >
            <span aria-hidden="true">←</span>
            Back to Job History
          </button>
          <form
            aria-labelledby="job-history-form-heading"
            className="um-customer-form-panel"
            onSubmit={saveHistory}
          >
            <div className="um-customer-form-heading">
              <div>
                <h3 id="job-history-form-heading">
                  {form.mode === "add" ? "Add Job History" : "Edit Job History"}
                </h3>
                <p>Fields marked * are required.</p>
              </div>
            </div>
            {formError && (
              <p className="um-customer-form-error" role="alert">{formError}</p>
            )}
            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Employee <span aria-hidden="true">*</span></span>
                <input
                  readOnly
                  required
                  value={
                    selectedEmployeeRow
                      ? employeeLabel(selectedEmployeeRow)
                      : selectedEmployee
                  }
                />
              </label>
              <label className="um-customer-form-field">
                <span>Job <span aria-hidden="true">*</span></span>
                <select
                  onChange={(event) =>
                    setForm({ ...form, job_code: event.target.value })
                  }
                  required
                  value={form.job_code}
                >
                  <option value="">Select a Job</option>
                  {(options?.jobs ?? []).map((job) => (
                    <option key={job.job_code} value={job.job_code}>
                      {job.job_code} · {job.description || "Job"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="um-customer-form-field">
                <span>Department <span aria-hidden="true">*</span></span>
                <select
                  onChange={(event) =>
                    setForm({ ...form, department_code: event.target.value })
                  }
                  required
                  value={form.department_code}
                >
                  <option value="">Select a Department</option>
                  {(options?.departments ?? []).map((department) => (
                    <option
                      key={department.department_code}
                      value={department.department_code}
                    >
                      {department.department_code} · {department.name || "Department"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="um-customer-form-field">
                <span>Effective Date <span aria-hidden="true">*</span></span>
                <input
                  onChange={(event) =>
                    setForm({ ...form, effective_date: event.target.value })
                  }
                  required
                  type="date"
                  value={form.effective_date}
                />
              </label>
              <label className="um-customer-form-field">
                <span>Salary <span aria-hidden="true">*</span></span>
                <input
                  min="0"
                  onChange={(event) =>
                    setForm({ ...form, salary: event.target.value })
                  }
                  required
                  step="0.01"
                  type="number"
                  value={form.salary}
                />
              </label>
            </div>
            <div className="um-customer-form-footer">
              <button
                className="um-customer-form-submit"
                disabled={
                  saving ||
                  !options ||
                  !options.jobs.length ||
                  !options.departments.length ||
                  (form.mode === "add" && !employeeIsActive(selectedEmployeeRow))
                }
                type="submit"
              >
                {saving
                  ? "Saving..."
                  : form.mode === "add"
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
        <div>
          <h2 id="job-history-heading">
            {readOnly ? "Job History Timeline" : "Job History Management"}
          </h2>
          <p className="sub">{employeeLabel(employee)}</p>
        </div>
        <div className="um-customer-filter-actions">
          {canViewAdministrativeFields && canViewJobHistory && (
            <div aria-label="Filter Job History" className="um-customer-tabs" role="group">
              {(["active", "inactive", "all"] as const).map((filter) => (
                <button
                  aria-pressed={statusFilter === filter}
                  className={`um-customer-tab${statusFilter === filter ? " um-customer-tab-active" : ""}`}
                  key={filter}
                  onClick={() => setStatusFilter(filter)}
                  type="button"
                >
                  {filter === "all" ? "All" : filter[0].toUpperCase() + filter.slice(1)} (
                  {historyLoading || historyError
                    ? "—"
                    : counts[filter] ?? 0})
                </button>
              ))}
            </div>
          )}
          {!readOnly && canAddJobHistory && (
            <button
              className="um-customer-add"
              disabled={
                !selectedEmployee ||
                !employeeIsActive(selectedEmployeeRow)
              }
              onClick={() => void openAddForm()}
              type="button"
            >
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Job History
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <p className="um-customer-success" role="status">{successMessage}</p>
      )}
      {actionError && <p className="msg" role="alert">{actionError}</p>}

      {!canViewJobHistory ? (
        <div className="um-customer-empty" role="status">
          <h3>Job History is not visible</h3>
          <p>
            You may add a record if you have the Add Job History right, but
            viewing existing records requires View Job History.
          </p>
        </div>
      ) : !selectedEmployee ? (
        <div className="um-customer-empty">
          <h3>Select an Employee</h3>
          <p>Select an employee to view their Job History.</p>
        </div>
      ) : historyLoading ? (
        <div className="um-customer-empty" role="status">Loading Job History...</div>
      ) : historyError ? (
        <div className="um-customer-empty" role="alert">
          <h3>Job History unavailable</h3>
          <p>{historyError}</p>
        </div>
      ) : (
        <>
          <p className="um-customer-result-note">
            Current assignment:{" "}
            {currentAssignment
              ? `${currentAssignment.job} · ${currentAssignment.department || "No Department"} · Effective ${currentAssignment.effective_date}`
              : "No active assignment is effective as of today."}
          </p>
          {records.length === 0 ? (
            <div className="um-customer-empty">
              <h3>No Job History found</h3>
              <p>
                {canViewAdministrativeFields && counts.all === 0
                  ? "This employee has no Job History records."
                  : statusFilter === "active"
                  ? "This employee has no active Job History records."
                  : "Try a different status filter."}
              </p>
            </div>
          ) : (
            <div className="um-table-wrap">
              <table className="um-table">
                <thead>
                  <tr>
                    <th scope="col">Eff Date</th>
                    <th scope="col">Job</th>
                    <th scope="col">Department</th>
                    <th scope="col">Salary</th>
                    <th scope="col">Status</th>
                    <th scope="col">Stamp</th>
                    {!readOnly && <th scope="col">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => {
                    const key = recordKey(record);
                    const isCurrentAssignment =
                      currentAssignment !== null &&
                      recordKey(currentAssignment) === key;
                    return (
                      <tr key={key}>
                        <td>
                          {record.effective_date}
                          {isCurrentAssignment && (
                            <span className="um-status um-status-active um-timeline-flag">
                              Current
                            </span>
                          )}
                          {record.effective_date > today && (
                            <span className="um-status um-status-pending um-timeline-flag">
                              Future-effective
                            </span>
                          )}
                        </td>
                        <td>{record.job}</td>
                        <td>{record.department || "—"}</td>
                        <td>{displaySalary(record.salary)}</td>
                        <td>
                          <span
                            className={`um-status ${record.status === "Inactive" ? "um-status-inactive" : "um-status-active"}`}
                          >
                            <span aria-hidden="true" className="um-status-dot" />
                            {record.status}
                          </span>
                        </td>
                        <td>{record.stamp || "—"}</td>
                        {!readOnly && (
                          <td>
                            <div className="um-actions">
                              {record.status === "Active" && canEditJobHistory && (
                                <button
                                  className="um-action um-action-edit"
                                  onClick={() => void openEditForm(record)}
                                  type="button"
                                >
                                  Edit
                                </button>
                              )}
                              {record.status === "Active" && canDeleteJobHistory && (
                                <button
                                  className="um-action um-action-block"
                                  disabled={transitioningKey === key}
                                  onClick={() =>
                                    void transitionHistory(record, "delete")
                                  }
                                  type="button"
                                >
                                  Delete
                                </button>
                              )}
                              {record.status === "Inactive" &&
                                canRestoreJobHistory && (
                                  <button
                                    className="um-action um-action-restore"
                                    disabled={transitioningKey === key}
                                    onClick={() =>
                                      void transitionHistory(record, "restore")
                                    }
                                    type="button"
                                  >
                                    Restore
                                  </button>
                                )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  );
}
