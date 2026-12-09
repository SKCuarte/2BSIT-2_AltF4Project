"use client";

import { useEffect, useState, type FormEvent } from "react";

type JobRole = "User" | "Admin" | "Superadmin";
type StatusFilter = "active" | "inactive" | "all";
type Job = {
  job_code: string;
  description: string;
  status: "Active" | "Inactive";
  stamp: string;
  is_deleted?: boolean;
};
type JobForm = {
  mode: "create" | "edit";
  job_code: string;
  job_description: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

function isJobListResponse(
  value: unknown,
  includeAdministrativeFields: boolean
): value is {
  jobs: Job[];
  counts: { active: number; inactive: number; all: number };
} {
  return isRecord(value) &&
    Array.isArray(value.jobs) &&
    value.jobs.every((job) =>
      isRecord(job) &&
      typeof job.job_code === "string" &&
      typeof job.description === "string" &&
      (job.status === "Active" || job.status === "Inactive") &&
      typeof job.stamp === "string" &&
      (includeAdministrativeFields
        ? typeof job.is_deleted === "boolean"
        : !("is_deleted" in job))
    ) &&
    isRecord(value.counts) &&
    typeof value.counts.active === "number" &&
    typeof value.counts.inactive === "number" &&
    typeof value.counts.all === "number";
}

function isTransitionResponse(value: unknown): value is { job_code: string } {
  return isRecord(value) && typeof value.job_code === "string";
}

export function JobList({
  role,
  canAddJob,
  canEditJob,
  canDeleteJob,
  canRestoreJob,
}: {
  role: JobRole;
  canAddJob: boolean;
  canEditJob: boolean;
  canDeleteJob: boolean;
  canRestoreJob: boolean;
}) {
  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";
  const [jobs, setJobs] = useState<Job[]>([]);
  const [counts, setCounts] = useState({ active: 0, inactive: 0, all: 0 });
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("active");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [form, setForm] = useState<JobForm | null>(null);
  const [formError, setFormError] = useState("");
  const [actionError, setActionError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [transitioningCode, setTransitioningCode] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadJobs() {
      setLoading(true);
      setErrorMessage("");
      const params = new URLSearchParams({
        deletion: canViewAdministrativeFields ? statusFilter : "active",
        search,
      });

      try {
        const response = await fetch(`/api/jobs?${params}`, {
          cache: "no-store",
          signal: controller.signal,
        });
        const result: unknown = await response.json();
        if (!active || controller.signal.aborted) return;
        if (!response.ok) {
          setJobs([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage(
            response.status === 403
              ? "You do not have access to these job records."
              : response.status === 401
                ? "Sign in to view jobs."
                : isErrorResponse(result)
                  ? result.error
                  : "Unable to load jobs. Please try again."
          );
          return;
        }
        if (!isJobListResponse(result, canViewAdministrativeFields)) {
          setJobs([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage("The job list response was invalid. Please try again.");
          return;
        }
        setJobs(result.jobs);
        setCounts(result.counts);
      } catch {
        if (active && !controller.signal.aborted) {
          setJobs([]);
          setCounts({ active: 0, inactive: 0, all: 0 });
          setErrorMessage("Unable to load jobs. Please check your connection.");
        }
      } finally {
        if (active && !controller.signal.aborted) setLoading(false);
      }
    }

    void loadJobs();
    return () => {
      active = false;
      controller.abort();
    };
  }, [canViewAdministrativeFields, refreshVersion, search, statusFilter]);

  function closeForm() {
    setForm(null);
    setFormError("");
  }

  function openCreateForm() {
    setSuccessMessage("");
    setActionError("");
    setForm({ mode: "create", job_code: "", job_description: "" });
  }

  function openEditForm(job: Job) {
    setSuccessMessage("");
    setActionError("");
    setForm({
      mode: "edit",
      job_code: job.job_code,
      job_description: job.description,
    });
  }

  async function saveJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || saving) return;

    const jobCode = form.job_code.trim();
    const jobDescription = form.job_description.trim();
    if (!jobCode) {
      setFormError("Job Code is required.");
      return;
    }
    if (Array.from(jobCode).length > 5) {
      setFormError("Job Code must be at most 5 characters.");
      return;
    }
    if (Array.from(jobDescription).length > 20) {
      setFormError("Job Description must be at most 20 characters.");
      return;
    }

    setSaving(true);
    setFormError("");
    setActionError("");
    setSuccessMessage("");
    try {
      const response = await fetch("/api/jobs", {
        method: form.mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_code: jobCode,
          job_description: jobDescription,
        }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this job. Please try again."
        );
        return;
      }
      if (!isTransitionResponse(result) || result.job_code !== jobCode) {
        setFormError("The job response was invalid. Refresh the list and try again.");
        return;
      }

      setForm(null);
      setSuccessMessage(
        form.mode === "create" ? "Job added." : "Job changes saved."
      );
      if (form.mode === "create") setStatusFilter("active");
      setRefreshVersion((current) => current + 1);
    } catch {
      setFormError("Unable to save this job. Please check your connection.");
    } finally {
      setSaving(false);
    }
  }

  async function transitionJob(
    job: Job,
    action: "delete" | "restore"
  ) {
    if (transitioningCode) return;
    if (!window.confirm(
      action === "delete"
        ? `Delete ${job.description || job.job_code}? Active Job History may prevent this change.`
        : `Restore ${job.description || job.job_code} to the active job list?`
    )) {
      return;
    }

    setTransitioningCode(job.job_code);
    setActionError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/jobs/${encodeURIComponent(job.job_code)}`,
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
            : `Unable to ${action} this job. Please try again.`
        );
        return;
      }
      if (!isTransitionResponse(result) || result.job_code !== job.job_code) {
        setActionError("The job response was invalid. Refresh the list and try again.");
        return;
      }
      setSuccessMessage(action === "delete" ? "Job deleted." : "Job restored.");
      setRefreshVersion((current) => current + 1);
    } catch {
      setActionError(`Unable to ${action} this job. Please check your connection.`);
    } finally {
      setTransitioningCode(null);
    }
  }

  return (
    <section
      aria-labelledby={form ? "job-form-heading" : "job-list-heading"}
      className={`customer-list${form ? " customer-list-form-open" : ""}`}
    >
      {form && (
        <>
          <button className="um-customer-back" onClick={closeForm} type="button">
            <span aria-hidden="true">←</span>
            Back to job list
          </button>
          <form
            aria-labelledby="job-form-heading"
            className="um-customer-form-panel"
            onSubmit={saveJob}
          >
            <div className="um-customer-form-heading">
              <div>
                <h3 id="job-form-heading">
                  {form.mode === "create" ? "Add Job" : "Edit Job"}
                </h3>
                <p>
                  {form.mode === "create"
                    ? "Fields marked * are required."
                    : `${form.job_code} · Job`}
                </p>
              </div>
            </div>
            {formError && (
              <p className="um-customer-form-error" role="alert">{formError}</p>
            )}
            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Job Code <span aria-hidden="true">*</span></span>
                <input
                  autoFocus={form.mode === "create"}
                  maxLength={5}
                  onChange={(event) =>
                    setForm({ ...form, job_code: event.target.value })
                  }
                  placeholder="e.g. J-001"
                  readOnly={form.mode === "edit"}
                  required
                  value={form.job_code}
                />
              </label>
              <label className="um-customer-form-field">
                <span>Job Description <span aria-hidden="true">*</span></span>
                <input
                  maxLength={20}
                  onChange={(event) =>
                    setForm({ ...form, job_description: event.target.value })
                  }
                  placeholder="Job Description"
                  required
                  value={form.job_description}
                />
              </label>
            </div>
            <div className="um-customer-form-footer">
              <button className="um-customer-form-submit" disabled={saving} type="submit">
                {saving ? "Saving..." : form.mode === "create" ? "Save" : "Save Changes"}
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
        <h2 id="job-list-heading">Job Management</h2>
        <div className="um-customer-filter-actions">
          <div aria-label="Filter jobs" className="um-customer-tabs" role="group">
            {(["active", "inactive", "all"] as const)
              .filter((filter) =>
                canViewAdministrativeFields || filter === "active"
              )
              .map((filter) => (
                <button
                  aria-pressed={statusFilter === filter}
                  className={`um-customer-tab${statusFilter === filter ? " um-customer-tab-active" : ""}`}
                  key={filter}
                  onClick={() => setStatusFilter(filter)}
                  type="button"
                >
                  {filter === "all" ? "All" : filter[0].toUpperCase() + filter.slice(1)} (
                  {loading || errorMessage ? "—" : counts[filter]})
                </button>
              ))}
          </div>
          <label className="um-customer-search">
            <span className="sr-only">Search jobs by code or description</span>
            <input
              aria-label="Search jobs by code or description"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search jobs..."
              type="search"
              value={search}
            />
          </label>
          {canAddJob && (
            <button className="um-customer-add" onClick={openCreateForm} type="button">
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Job
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <p className="um-customer-success" role="status">{successMessage}</p>
      )}
      {actionError && <p className="msg" role="alert">{actionError}</p>}

      {loading ? (
        <div className="um-customer-empty" role="status">Loading jobs...</div>
      ) : errorMessage ? (
        <div className="um-customer-empty" role="alert">
          <h3>Job list unavailable</h3>
          <p>{errorMessage}</p>
        </div>
      ) : jobs.length === 0 ? (
        <div className="um-customer-empty">
          <h3>No jobs found</h3>
          <p>Try a different search or filter.</p>
        </div>
      ) : (
        <div className="um-table-wrap">
          <table className="um-table">
            <thead>
              <tr>
                <th scope="col">Job Code</th>
                <th scope="col">Description</th>
                <th scope="col">Status</th>
                <th scope="col">Stamp</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <tr key={job.job_code}>
                  <td><code>{job.job_code}</code></td>
                  <td>{job.description || "—"}</td>
                  <td>
                    <span className={`um-status ${job.status === "Inactive" ? "um-status-inactive" : "um-status-active"}`}>
                      <span aria-hidden="true" className="um-status-dot" />
                      {job.status}
                    </span>
                  </td>
                  <td>{job.stamp || "—"}</td>
                  <td>
                    <div className="um-actions">
                      {job.status === "Active" && canEditJob && (
                        <button
                          className="um-action um-action-edit"
                          onClick={() => openEditForm(job)}
                          type="button"
                        >
                          Edit
                        </button>
                      )}
                      {job.status === "Active" && canDeleteJob && (
                        <button
                          className="um-action um-action-block"
                          disabled={transitioningCode === job.job_code}
                          onClick={() => void transitionJob(job, "delete")}
                          type="button"
                        >
                          Delete
                        </button>
                      )}
                      {canRestoreJob && job.status === "Inactive" && (
                        <button
                          className="um-action um-action-restore"
                          disabled={transitioningCode === job.job_code}
                          onClick={() => void transitionJob(job, "restore")}
                          type="button"
                        >
                          Restore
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
