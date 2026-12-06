"use client";

import { useEffect, useState } from "react";
import {
  filterCustomers,
  getCustomerStatusCounts,
  type CustomerStatusFilter,
} from "@/lib/customer-list";

type CustomerRole = "User" | "Admin" | "Superadmin";

type Customer = {
  customer_id: string;
  customer_name: string;
  customer_address: string | null;
  terms: string | null;
  status?: string;
  stamp?: string;
};

function isCustomerListResponse(value: unknown, includeAdministrativeFields: boolean): value is {
  customers: Customer[];
} {
  return typeof value === "object" &&
    value !== null &&
    "customers" in value &&
    Array.isArray(value.customers) &&
    value.customers.every((customer) =>
      typeof customer === "object" &&
      customer !== null &&
      "customer_id" in customer &&
      typeof customer.customer_id === "string" &&
      "customer_name" in customer &&
      typeof customer.customer_name === "string" &&
      "customer_address" in customer &&
      (typeof customer.customer_address === "string" || customer.customer_address === null) &&
      "terms" in customer &&
      (typeof customer.terms === "string" || customer.terms === null) &&
      (includeAdministrativeFields
        ? "status" in customer && typeof customer.status === "string" &&
          "stamp" in customer && typeof customer.stamp === "string"
        : !("status" in customer) && !("stamp" in customer))
    );
}

function isErrorResponse(value: unknown): value is { error: string } {
  return typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string";
}

export function CustomerList({ role }: { role: CustomerRole }) {
  const canViewAdministrativeFields = role === "Admin" || role === "Superadmin";
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [status, setStatus] = useState<CustomerStatusFilter>("active");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadCustomers() {
      setLoading(true);
      setErrorMessage("");
      const params = new URLSearchParams({
        status: canViewAdministrativeFields ? "all" : "active",
      });

      try {
        const response = await fetch(`/api/customers?${params}`, {
          signal: controller.signal,
          cache: "no-store",
        });
        const result: unknown = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setCustomers([]);
          setErrorMessage(
            response.status === 403
              ? "You do not have access to these customer records."
              : response.status === 401
                ? "Sign in to view customers."
                : isErrorResponse(result)
                  ? result.error
                  : "Unable to load customers. Please try again."
          );
          return;
        }
        if (!isCustomerListResponse(result, canViewAdministrativeFields)) {
          setCustomers([]);
          setErrorMessage("The customer list response was invalid. Please try again.");
          return;
        }
        setCustomers(result.customers);
      } catch {
        if (!cancelled) {
          setCustomers([]);
          setErrorMessage("Unable to load customers. Please check your connection and try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadCustomers();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canViewAdministrativeFields]);

  const visibleCustomers = filterCustomers(customers, status, search);
  const customerCounts = getCustomerStatusCounts(customers);
  const countLabel = loading || errorMessage ? "—" : undefined;
  const trimmedSearch = search.trim();
  const hasActiveFilters = trimmedSearch.length > 0 || status !== "active";
  const resultSummary = trimmedSearch
    ? `Showing ${visibleCustomers.length} result${visibleCustomers.length === 1 ? "" : "s"} for "${trimmedSearch}".`
    : `Showing ${visibleCustomers.length} ${status === "all" ? "" : `${status} `}customer${visibleCustomers.length === 1 ? "" : "s"}.`;
  const emptyStatusDescription =
    status === "active"
      ? "all active customers."
      : status === "inactive"
        ? "inactive customers."
        : "all customer records.";
  const emptyHeading = hasActiveFilters
    ? "No customers match your filters."
    : "No active customers found.";
  const emptyDescription = hasActiveFilters
    ? `Try a different name or ID, or clear the filters to see ${emptyStatusDescription}`
    : "Active customer records will appear here.";

  function clearFilters() {
    setSearch("");
    setStatus("active");
  }

  return (
    <section aria-labelledby="customer-list-heading" className="customer-list">
      <div className="um-directory-heading">
        <h2 id="customer-list-heading">Customer Management</h2>
        <div className="um-customer-filter-actions">
          {canViewAdministrativeFields && (
            <div aria-label="Filter customers by status" className="um-customer-tabs" role="group">
              {(["active", "inactive", "all"] as const).map((filter) => (
                <button
                  aria-pressed={status === filter}
                  className={`um-customer-tab${status === filter ? " um-customer-tab-active" : ""}`}
                  key={filter}
                  onClick={() => setStatus(filter)}
                  type="button"
                >
                  {filter === "all" ? "All" : filter[0].toUpperCase() + filter.slice(1)} (
                  {countLabel ?? customerCounts[filter]})
                </button>
              ))}
            </div>
          )}
          <label className="um-customer-search">
            <span className="sr-only">Search customers by number, name, address, or payment terms</span>
            <input
              aria-label="Search customers by number, name, address, or payment terms"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search customers..."
              type="search"
              value={search}
            />
          </label>
          <button className="um-customer-add" disabled type="button">
            <span aria-hidden="true" className="um-customer-add-icon">+</span>
            Add Customer
          </button>
        </div>
      </div>

      <div className="um-customer-controls">
        {hasActiveFilters && (
          <button className="um-customer-clear" onClick={clearFilters} type="button">
            Clear filters
          </button>
        )}
      </div>

      {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}

      {loading ? (
        <div className="um-customer-empty" role="status">Loading customers…</div>
      ) : errorMessage ? (
        <div className="um-customer-empty" role="status">Customer list unavailable.</div>
      ) : visibleCustomers.length === 0 ? (
        <div className="um-customer-empty">
          <span className="um-customer-empty-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24">
              <circle cx="10.5" cy="10.5" r="6.5" />
              <path d="m15.5 15.5 5 5" />
            </svg>
          </span>
          <h3>{emptyHeading}</h3>
          <p>{emptyDescription}</p>
          {hasActiveFilters && (
            <button className="um-customer-clear" onClick={clearFilters} type="button">
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="um-table-wrap">
            <table className="um-table">
              <thead>
                <tr>
                  <th scope="col">Cust No.</th>
                  <th scope="col">Customer Name</th>
                  <th scope="col">Address</th>
                  <th scope="col">Pay Terms</th>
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
                {visibleCustomers.map((customer) => (
                  <tr key={customer.customer_id}>
                    <td><code>{customer.customer_id}</code></td>
                    <td>{customer.customer_name}</td>
                    <td>{customer.customer_address || "—"}</td>
                    <td>{customer.terms || "—"}</td>
                    {canViewAdministrativeFields && (
                      <>
                        <td>
                          <span className={`um-status um-status-${customer.status?.toLowerCase()}`}>
                            <span aria-hidden="true" className="um-status-dot" />
                            {customer.status}
                          </span>
                        </td>
                        <td>{customer.stamp || "—"}</td>
                      </>
                    )}
                    <td>
                      <div aria-label={`Actions for ${customer.customer_name}`} className="um-actions">
                        {customer.status === "Active" ? (
                          <>
                            <button
                              aria-label={`Edit ${customer.customer_name}`}
                              className="um-action um-action-edit"
                              disabled
                              type="button"
                            >
                              Edit
                            </button>
                            <button
                              aria-label={`Delete ${customer.customer_name}`}
                              className="um-action um-action-block"
                              disabled
                              type="button"
                            >
                              Delete
                            </button>
                          </>
                        ) : customer.status === "Inactive" ? (
                          <button
                            aria-label={`Restore ${customer.customer_name}`}
                            className="um-action um-action-unblock"
                            disabled
                            type="button"
                          >
                            Restore
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="um-customer-result-note">{resultSummary}</p>
        </>
      )}

      {canViewAdministrativeFields && (
        <div aria-label="Permission key" className="um-customer-permission-key">
          <strong>Permission key</strong>
          <span><b>A</b> Add Customer</span>
          <span><b>E</b> Edit Customer</span>
          <span><b>D</b> Delete Customer</span>
          <span><b>R</b> Restore</span>
        </div>
      )}
    </section>
  );
}
