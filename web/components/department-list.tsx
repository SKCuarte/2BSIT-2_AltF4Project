"use client";

import { useEffect, useState, type FormEvent } from "react";

type DepartmentRole = "User" | "Admin" | "Superadmin";
type DeletionFilter = "active" | "inactive" | "all";
type Department = {
  department_code: string;
  department_name: string;
  is_deleted?: boolean;
  stamp?: string;
};
type DepartmentForm = {
  mode: "create" | "edit";
  department_code: string;
  department_name: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

function isDepartmentListResponse(
  value: unknown,
  includeAdministrativeFields: boolean
): value is {
  departments: Department[];
  counts?: { active: number; inactive: number; all: number };
} {
  return isRecord(value) &&
    Array.isArray(value.departments) &&
    value.departments.every((department) =>
      isRecord(department) &&
      typeof department.department_code === "string" &&
      typeof department.department_name === "string" &&
      (includeAdministrativeFields
        ? typeof department.is_deleted === "boolean" &&
          typeof department.stamp === "string"
        : !("is_deleted" in department) && !("stamp" in department))
    ) &&
    (value.counts === undefined ||
      (isRecord(value.counts) &&
        typeof value.counts.active === "number" &&
        typeof value.counts.inactive === "number" &&
        typeof value.counts.all === "number"));
}

function isTransitionResponse(
  value: unknown
): value is { department_code: string } {
  return isRecord(value) && typeof value.department_code === "string";
}

export function DepartmentList({
  role,
  canAddDepartment,
  canEditDepartment,
  canDeleteDepartment,
  canRestoreDepartment,
}: {
  role: DepartmentRole;
  canAddDepartment: boolean;
  canEditDepartment: boolean;
  canDeleteDepartment: boolean;
  canRestoreDepartment: boolean;
}) {
  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";
  const [departments, setDepartments] = useState<Department[]>([]);
  const [counts, setCounts] = useState({ active: 0, inactive: 0, all: 0 });
  const [deletion, setDeletion] = useState<DeletionFilter>("active");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [form, setForm] = useState<DepartmentForm | null>(null);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [transitioningCode, setTransitioningCode] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadDepartments() {
      setLoading(true);
      setErrorMessage("");
      const params = new URLSearchParams({
        deletion: canViewAdministrativeFields ? deletion : "active",
        search,
      });

      try {
        const response = await fetch(`/api/departments?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result: unknown = await response.json();
        if (!active || controller.signal.aborted) return;
        if (!response.ok) {
          setDepartments([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage(
            response.status === 403
              ? "You do not have access to these department records."
              : response.status === 401
                ? "Sign in to view departments."
                : isErrorResponse(result)
                  ? result.error
                  : "Unable to load departments. Please try again."
          );
          return;
        }
        if (!isDepartmentListResponse(result, canViewAdministrativeFields)) {
          setDepartments([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage("The department list response was invalid. Please try again.");
          return;
        }
        setDepartments(result.departments);
        setCounts(result.counts ?? { active: 0, inactive: 0, all: 0 });
      } catch {
        if (active && !controller.signal.aborted) {
          setDepartments([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage("Unable to load departments. Please check your connection.");
        }
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    }

    void loadDepartments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [canViewAdministrativeFields, deletion, refreshVersion, search]);

  function closeForm() {
    setForm(null);
    setFormError("");
  }

  function openCreateForm() {
    setSuccessMessage("");
    setActionError("");
    setForm({ mode: "create", department_code: "", department_name: "" });
  }

  function openEditForm(department: Department) {
    setSuccessMessage("");
    setActionError("");
    setForm({
      mode: "edit",
      department_code: department.department_code,
      department_name: department.department_name,
    });
  }

  async function saveDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving) return;

    const departmentCode = form.department_code.trim();
    const departmentName = form.department_name.trim();
    if (!departmentCode || !departmentName) {
      setFormError("Department code and name are required.");
      return;
    }

    setSaving(true);
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/departments", {
        method: form.mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          department_code: departmentCode,
          department_name: departmentName,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this department. Please try again."
        );
        return;
      }
      if (!isTransitionResponse(result) || result.department_code !== departmentCode) {
        setFormError("The department response was invalid. Refresh the list and try again.");
        return;
      }

      setForm(null);
      setSuccessMessage(
        form.mode === "create" ? "Department added." : "Department changes saved."
      );
      if (form.mode === "create") setDeletion("active");
      setRefreshVersion((current) => current + 1);
    } catch {
      setFormError("Unable to save this department. Please check your connection.");
    } finally {
      setSaving(false);
    }
  }

  async function transitionDepartment(
    department: Department,
    action: "delete" | "restore"
  ) {
    if (transitioningCode) return;
    if (!window.confirm(
      action === "delete"
        ? `Deactivate ${department.department_name}? Active Job History may prevent this change.`
        : `Restore ${department.department_name} to the active department list?`
    )) {
      return;
    }

    setTransitioningCode(department.department_code);
    setActionError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/departments/${encodeURIComponent(department.department_code)}`,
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
            : `Unable to ${action} this department. Please try again.`
        );
        return;
      }
      if (
        !isTransitionResponse(result) ||
        result.department_code !== department.department_code
      ) {
        setActionError("The department update response was invalid. Refresh the list and try again.");
        return;
      }

      setSuccessMessage(
        action === "delete" ? "Department deactivated." : "Department restored."
      );
      setRefreshVersion((current) => current + 1);
    } catch {
      setActionError(`Unable to ${action} this department. Please check your connection.`);
    } finally {
      setTransitioningCode(null);
    }
  }

  return (
    <section
      aria-labelledby={form ? "department-form-heading" : "department-list-heading"}
      className={`customer-list${form ? " customer-list-form-open" : ""}`}
    >
      {form && (
        <>
          <button className="um-customer-back" onClick={closeForm} type="button">
            <span aria-hidden="true">←</span>
            Back to department list
          </button>
          <form
            aria-labelledby="department-form-heading"
            className="um-customer-form-panel"
            onSubmit={saveDepartment}
          >
            <div className="um-customer-form-heading">
              <div>
                <h3 id="department-form-heading">
                  {form.mode === "create" ? "Add department" : "Edit department"}
                </h3>
                <p>
                  {form.mode === "create"
                    ? "Fields marked * are required."
                    : `${form.department_name} · ${form.department_code}`}
                </p>
              </div>
            </div>
            {formError && (
              <p className="um-customer-form-error" role="alert">{formError}</p>
            )}
            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Department code <span aria-hidden="true">*</span></span>
                <input
                  autoFocus={form.mode === "create"}
                  maxLength={3}
                  onChange={(event) =>
                    setForm({ ...form, department_code: event.target.value })
                  }
                  placeholder="e.g. IT"
                  readOnly={form.mode === "edit"}
                  required
                  value={form.department_code}
                />
                <span className="um-customer-field-hint">
                  Up to 3 characters. The code cannot be changed after creation.
                </span>
              </label>
              <label className="um-customer-form-field">
                <span>Department name <span aria-hidden="true">*</span></span>
                <input
                  maxLength={20}
                  onChange={(event) =>
                    setForm({ ...form, department_name: event.target.value })
                  }
                  placeholder="Department name"
                  required
                  value={form.department_name}
                />
                <span className="um-customer-field-hint">Up to 20 characters.</span>
              </label>
            </div>
            <div className="um-customer-form-footer">
              <button className="um-customer-form-submit" disabled={saving} type="submit">
                {saving ? "Saving..." : form.mode === "create" ? "Save department" : "Save changes"}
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
        <h2 id="department-list-heading">Department Management</h2>
        <div className="um-customer-filter-actions">
          {canViewAdministrativeFields && (
            <div aria-label="Filter departments" className="um-customer-tabs" role="group">
              {(["active", "inactive", "all"] as const).map((filter) => (
                <button
                  aria-pressed={deletion === filter}
                  className={`um-customer-tab${deletion === filter ? " um-customer-tab-active" : ""}`}
                  key={filter}
                  onClick={() => setDeletion(filter)}
                  type="button"
                >
                  {filter === "all" ? "All" : filter[0].toUpperCase() + filter.slice(1)} (
                  {loading || errorMessage ? "—" : counts[filter]})
                </button>
              ))}
            </div>
          )}
          <label className="um-customer-search">
            <span className="sr-only">Search departments by code or name</span>
            <input
              aria-label="Search departments by code or name"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search departments..."
              type="search"
              value={search}
            />
          </label>
          {canAddDepartment && (
            <button className="um-customer-add" onClick={openCreateForm} type="button">
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Department
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <p className="um-customer-success" role="status">{successMessage}</p>
      )}
      {actionError && <p className="msg" role="alert">{actionError}</p>}

      {loading ? (
        <div className="um-customer-empty" role="status">Loading departments...</div>
      ) : errorMessage ? (
        <div className="um-customer-empty" role="alert">
          <h3>Department list unavailable</h3>
          <p>{errorMessage}</p>
        </div>
      ) : departments.length === 0 ? (
        <div className="um-customer-empty">
          <h3>No departments found</h3>
          <p>Try a different search or filter.</p>
        </div>
      ) : (
        <div className="um-table-wrap">
          <table className="um-table">
            <thead>
              <tr>
                <th scope="col">Department Code</th>
                <th scope="col">Department Name</th>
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
              {departments.map((department) => (
                <tr key={department.department_code}>
                  <td><code>{department.department_code}</code></td>
                  <td>{department.department_name || "—"}</td>
                  {canViewAdministrativeFields && (
                    <>
                      <td>
                        <span className={`um-status ${department.is_deleted ? "um-status-inactive" : "um-status-active"}`}>
                          <span aria-hidden="true" className="um-status-dot" />
                          {department.is_deleted ? "Inactive" : "Active"}
                        </span>
                      </td>
                      <td>{department.stamp || "—"}</td>
                    </>
                  )}
                  <td>
                    <div className="um-row-actions">
                      {department.is_deleted ? (
                        canRestoreDepartment && (
                          <button
                            className="um-action"
                            disabled={transitioningCode === department.department_code}
                            onClick={() => void transitionDepartment(department, "restore")}
                            type="button"
                          >
                            {transitioningCode === department.department_code
                              ? "Restoring..."
                              : "Restore"}
                          </button>
                        )
                      ) : (
                        <>
                          {canEditDepartment && (
                            <button
                              className="um-action"
                              onClick={() => openEditForm(department)}
                              type="button"
                            >
                              Edit
                            </button>
                          )}
                          {canDeleteDepartment && (
                            <button
                              className="um-action danger"
                              disabled={transitioningCode === department.department_code}
                              onClick={() => void transitionDepartment(department, "delete")}
                              type="button"
                            >
                              {transitioningCode === department.department_code
                                ? "Deactivating..."
                                : "Delete"}
                            </button>
                          )}
                        </>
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
