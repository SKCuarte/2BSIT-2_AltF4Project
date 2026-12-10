"use client";

import { useEffect, useState, type FormEvent } from "react";

type AuditLogEntry = {
  audit_identifier: string;
  occurred_at: string;
  table_name: string;
  action: string;
  actor: string | null;
  record_key: string | null;
};

type AuditLogPage = {
  entries: AuditLogEntry[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
};

type Filters = {
  startDate: string;
  endDate: string;
  actor: string;
  table: string;
  action: string;
};

const EMPTY_FILTERS: Filters = {
  startDate: "",
  endDate: "",
  actor: "",
  table: "",
  action: "",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("en-MY", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Kuala_Lumpur",
});

function isAuditLogPage(value: unknown): value is AuditLogPage {
  if (
    typeof value !== "object" ||
    value === null ||
    !("entries" in value) ||
    !Array.isArray(value.entries) ||
    !("page" in value) ||
    !Number.isSafeInteger(value.page) ||
    !("pageSize" in value) ||
    !Number.isSafeInteger(value.pageSize) ||
    !("total" in value) ||
    !Number.isSafeInteger(value.total) ||
    !("totalPages" in value) ||
    !Number.isSafeInteger(value.totalPages)
  ) {
    return false;
  }
  return value.entries.every((entry: unknown) =>
    typeof entry === "object" &&
    entry !== null &&
    "audit_identifier" in entry &&
    typeof entry.audit_identifier === "string" &&
    "occurred_at" in entry &&
    typeof entry.occurred_at === "string" &&
    Number.isFinite(Date.parse(entry.occurred_at)) &&
    "table_name" in entry &&
    typeof entry.table_name === "string" &&
    "action" in entry &&
    typeof entry.action === "string" &&
    "actor" in entry &&
    (typeof entry.actor === "string" || entry.actor === null) &&
    "record_key" in entry &&
    (typeof entry.record_key === "string" || entry.record_key === null)
  );
}

function formatTimestamp(value: string) {
  return DATE_FORMATTER.format(new Date(value));
}

export function AuditLogViewer() {
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [activeFilters, setActiveFilters] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<AuditLogPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ page: String(page) });
    for (const [key, value] of Object.entries(activeFilters)) {
      if (value) query.set(key, value);
    }

    fetch(`/api/admin/audit-log?${query.toString()}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const body: unknown = await response.json();
        if (!response.ok) {
          const message =
            typeof body === "object" &&
            body !== null &&
            "error" in body &&
            typeof body.error === "string"
              ? body.error
              : "Unable to load audit records.";
          throw new Error(message);
        }
        if (!isAuditLogPage(body)) {
          throw new Error("The audit-log response was invalid.");
        }
        return body;
      })
      .then((data) => {
        setResult(data);
      })
      .catch((cause: unknown) => {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        setResult(null);
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load audit records."
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [activeFilters, page]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError("");
    setPage(1);
    setActiveFilters({ ...filters });
  }

  function clearFilters() {
    setFilters(EMPTY_FILTERS);
    const hasActiveFilters = Object.values(activeFilters).some(Boolean);
    if (!hasActiveFilters && page === 1) return;
    setLoading(true);
    setError("");
    setActiveFilters(EMPTY_FILTERS);
    setPage(1);
  }

  function changePage(nextPage: number) {
    setLoading(true);
    setError("");
    setPage(nextPage);
  }

  return (
    <div className="audit-log-viewer">
      <form
        aria-label="Audit log filters"
        className="report-filter report-top-filter audit-log-filters"
        onSubmit={applyFilters}
      >
        <div className="report-filter-field">
          <label htmlFor="audit-start-date">Start date</label>
          <input
            id="audit-start-date"
            type="date"
            value={filters.startDate}
            onChange={(event) =>
              setFilters({ ...filters, startDate: event.target.value })
            }
          />
        </div>
        <div className="report-filter-field">
          <label htmlFor="audit-end-date">End date</label>
          <input
            id="audit-end-date"
            type="date"
            value={filters.endDate}
            onChange={(event) =>
              setFilters({ ...filters, endDate: event.target.value })
            }
          />
        </div>
        <div className="report-filter-field">
          <label htmlFor="audit-actor">Actor</label>
          <input
            id="audit-actor"
            type="text"
            maxLength={320}
            value={filters.actor}
            onChange={(event) =>
              setFilters({ ...filters, actor: event.target.value })
            }
          />
        </div>
        <div className="report-filter-field">
          <label htmlFor="audit-table">Entity / table</label>
          <input
            id="audit-table"
            type="text"
            maxLength={255}
            value={filters.table}
            onChange={(event) =>
              setFilters({ ...filters, table: event.target.value })
            }
          />
        </div>
        <div className="report-filter-field">
          <label htmlFor="audit-action">Action</label>
          <input
            id="audit-action"
            type="text"
            maxLength={100}
            value={filters.action}
            onChange={(event) =>
              setFilters({ ...filters, action: event.target.value })
            }
          />
        </div>
        <button className="report-button" type="submit">
          Apply filters
        </button>
        <button
          className="report-button report-button-secondary"
          onClick={clearFilters}
          type="button"
        >
          Clear
        </button>
      </form>

      {loading && <p className="report-message" role="status">Loading audit records…</p>}
      {!loading && error && (
        <p className="report-message report-error" role="alert">{error}</p>
      )}
      {!loading && !error && result && result.entries.length === 0 && (
        <p className="report-message" role="status">
          No audit records match these filters.
        </p>
      )}
      {!loading && !error && result && result.entries.length > 0 && (
        <>
          <p className="report-parameters" aria-live="polite">
            {result.total} {result.total === 1 ? "record" : "records"}
          </p>
          <div className="report-table-wrap">
            <table aria-label="Audit log records" className="report-table audit-log-table">
              <thead>
                <tr>
                  <th scope="col">Timestamp (Kuala Lumpur)</th>
                  <th scope="col">Actor</th>
                  <th scope="col">Action</th>
                  <th scope="col">Entity / table</th>
                  <th scope="col">Record key</th>
                </tr>
              </thead>
              <tbody>
                {result.entries.map((entry) => (
                  <tr key={entry.audit_identifier}>
                    <td><time dateTime={entry.occurred_at}>{formatTimestamp(entry.occurred_at)}</time></td>
                    <td>{entry.actor ?? "—"}</td>
                    <td>{entry.action}</td>
                    <td>{entry.table_name}</td>
                    <td>{entry.record_key ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav aria-label="Audit log pages" className="audit-log-pagination">
            <button
              className="report-button report-button-secondary"
              disabled={result.page <= 1}
              onClick={() => changePage(result.page - 1)}
              type="button"
            >
              Previous
            </button>
            <span aria-live="polite">
              Page {result.page} of {result.totalPages}
            </span>
            <button
              className="report-button report-button-secondary"
              disabled={result.page >= result.totalPages}
              onClick={() => changePage(result.page + 1)}
              type="button"
            >
              Next
            </button>
          </nav>
        </>
      )}
    </div>
  );
}
