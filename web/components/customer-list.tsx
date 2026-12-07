"use client";

import { useEffect, useState, type FormEvent } from "react";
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
  is_deleted?: boolean;
};

type CustomerForm = {
  mode: "create" | "edit";
  customer_id: string;
  customer_name: string;
  customer_address: string;
  terms: string;
};

type CustomerFieldErrors = Partial<
  Record<"customer_id" | "customer_name" | "customer_address" | "terms", string>
>;

function isCustomerListResponse(
  value: unknown,
  includeAdministrativeFields: boolean,
  requireDeletionState = true
): value is {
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
          "stamp" in customer && typeof customer.stamp === "string" &&
          (requireDeletionState
            ? "is_deleted" in customer && typeof customer.is_deleted === "boolean"
            : !("is_deleted" in customer) || typeof customer.is_deleted === "boolean")
        : !("status" in customer) && !("stamp" in customer) &&
          !("is_deleted" in customer))
    );
}

function isCustomerMutationResponse(
    value: unknown,
    includeAdministrativeFields: boolean
): value is { customer: Customer } {
    return typeof value === "object" &&
      value !== null &&
      "customer" in value &&
      isCustomerListResponse(
        { customers: [value.customer] },
          includeAdministrativeFields,
          false
      );
}

function isCustomerTransitionResponse(
  value: unknown
): value is { customer_id: string } {
  return typeof value === "object" &&
    value !== null &&
    "customer_id" in value &&
    typeof value.customer_id === "string";
}

function isErrorResponse(value: unknown): value is { error: string } {
  return typeof value === "object" &&
    value !== null &&
    "error" in value &&
    typeof value.error === "string";
}

function isFieldErrorResponse(value: unknown): value is {
  fieldErrors: CustomerFieldErrors;
} {
  return typeof value === "object" &&
    value !== null &&
    "fieldErrors" in value &&
    typeof value.fieldErrors === "object" &&
    value.fieldErrors !== null;
}

export function CustomerList({
  role,
  canAddCustomer,
  canEditCustomer,
  canDeleteCustomer,
  canRestoreCustomer,
}: {
  role: CustomerRole;
  canAddCustomer: boolean;
  canEditCustomer: boolean;
  canDeleteCustomer: boolean;
  canRestoreCustomer: boolean;
}) {
  const canViewAdministrativeFields = role === "Admin" || role === "Superadmin";
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [status, setStatus] = useState<CustomerStatusFilter>("active");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<CustomerForm | null>(null);
  const [fieldErrors, setFieldErrors] = useState<CustomerFieldErrors>({});
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [transitioningCustomerId, setTransitioningCustomerId] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadCustomers() {
      setLoading(true);
      setErrorMessage("");
      const params = new URLSearchParams({
        status: canViewAdministrativeFields ? "all" : "active",
        deletion: canViewAdministrativeFields ? "all" : "active",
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
  }, [canViewAdministrativeFields, refreshVersion]);

  const deletionFilter =
    status === "active" ? "active" : status === "inactive" ? "inactive" : "all";
  const visibleCustomers = filterCustomers(
    customers,
    status,
    search,
    deletionFilter
  );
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

  function openCreateForm() {
    setForm({
      mode: "create",
      customer_id: "",
      customer_name: "",
      customer_address: "",
      terms: "",
    });
    setFieldErrors({});
    setFormError("");
    setSuccessMessage("");
  }

  function openEditForm(customer: Customer) {
    setForm({
      mode: "edit",
      customer_id: customer.customer_id,
      customer_name: customer.customer_name,
      customer_address: customer.customer_address ?? "",
      terms: customer.terms ?? "",
    });
    setFieldErrors({});
    setFormError("");
    setSuccessMessage("");
  }

  function closeForm() {
    setForm(null);
    setFieldErrors({});
    setFormError("");
  }

  async function saveCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;

    setSaving(true);
    setFieldErrors({});
    setFormError("");
    try {
      const response = await fetch("/api/customers", {
        method: form.mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: form.customer_id,
          customer_name: form.customer_name,
          customer_address: form.customer_address,
          terms: form.terms,
        }),
      });
      const result: unknown = await response.json();

      if (!response.ok) {
        setFieldErrors(isFieldErrorResponse(result) ? result.fieldErrors : {});
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this customer. Please try again."
        );
        return;
      }

      if (!isCustomerMutationResponse(result, canViewAdministrativeFields)) {
        setFormError("The saved customer response was invalid. Please refresh the list.");
        return;
      }

      const savedCustomer = result.customer;
      setCustomers((current) => {
        const remaining = current.filter(
          (customer) => customer.customer_id !== savedCustomer.customer_id
        );
        return [...remaining, savedCustomer].sort(
          (left, right) => left.customer_id.localeCompare(right.customer_id)
        );
      });
      setForm(null);
      setFieldErrors({});
      setFormError("");
      setSuccessMessage(
        form.mode === "create" ? "Customer added." : "Changes saved."
      );
      if (form.mode === "create") setStatus("active");
    } catch {
      setFormError("Unable to save this customer. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  async function transitionCustomer(
    customer: Customer,
    action: "delete" | "restore"
  ) {
    if (transitioningCustomerId) return;
    const actionLabel = action === "delete" ? "deactivate" : "restore";
    if (!window.confirm(
      action === "delete"
        ? `Deactivate ${customer.customer_name}? Active Sales may prevent this change.`
        : `Restore ${customer.customer_name} to the active customer list?`
    )) {
      return;
    }

    setTransitioningCustomerId(customer.customer_id);
    setActionError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/customers/${encodeURIComponent(customer.customer_id)}`,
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
            : `Unable to ${actionLabel} this customer. Please try again.`
        );
        return;
      }

      if (
        !isCustomerTransitionResponse(result) ||
        result.customer_id !== customer.customer_id
      ) {
        setActionError("The customer update response was invalid. Refresh the list and try again.");
        return;
      }

      setSuccessMessage(
        action === "delete" ? "Customer deactivated." : "Customer restored."
      );
      setRefreshVersion((current) => current + 1);
    } catch {
      setActionError(
        `Unable to ${actionLabel} this customer. Please check your connection and try again.`
      );
    } finally {
      setTransitioningCustomerId(null);
    }
  }

  return (
    <section
      aria-labelledby={form ? "customer-form-heading" : "customer-list-heading"}
      className={`customer-list${form ? " customer-list-form-open" : ""}`}
    >
      {form && (
        <>
        <button className="um-customer-back" onClick={closeForm} type="button">
          <span aria-hidden="true">←</span>
          Back to customer list
        </button>
        <form
          aria-labelledby="customer-form-heading"
          className="um-customer-form-panel"
          onSubmit={saveCustomer}
        >
          <div className="um-customer-form-heading">
            <div>
              <h3 id="customer-form-heading">
                {form.mode === "create" ? "Add customer" : "Edit customer"}
              </h3>
              <p>
                {form.mode === "create"
                  ? "Fields marked * are required."
                  : `${form.customer_name || "Customer"} · ${form.customer_id}`}
              </p>
            </div>
          </div>
          {formError && <p className="um-customer-form-error" role="alert">{formError}</p>}
          <div className="um-customer-form-grid">
            <label className="um-customer-form-field">
              <span>Customer ID <span aria-hidden="true">*</span></span>
              <input
                aria-describedby={fieldErrors.customer_id ? "customer-id-hint customer-id-error" : "customer-id-hint"}
                aria-invalid={Boolean(fieldErrors.customer_id)}
                autoFocus={form.mode === "create"}
                maxLength={form.mode === "create" ? 5 : 10}
                onChange={(event) => {
                  setForm({ ...form, customer_id: event.target.value });
                  setFieldErrors((current) => ({ ...current, customer_id: undefined }));
                }}
                placeholder="e.g. C-006"
                readOnly={form.mode === "edit"}
                required
                value={form.customer_id}
              />
              <span className="um-customer-field-hint" id="customer-id-hint">
                {form.mode === "create" ? "Up to 5 characters." : "Customer number cannot be changed."}
              </span>
              {fieldErrors.customer_id && (
                <span className="um-customer-field-error" id="customer-id-error">
                  {fieldErrors.customer_id}
                </span>
              )}
            </label>
            <label className="um-customer-form-field">
              <span>Customer name <span aria-hidden="true">*</span></span>
              <input
                aria-describedby={fieldErrors.customer_name ? "customer-name-hint customer-name-error" : "customer-name-hint"}
                aria-invalid={Boolean(fieldErrors.customer_name)}
                maxLength={100}
                onChange={(event) => {
                  setForm({ ...form, customer_name: event.target.value });
                  setFieldErrors((current) => ({ ...current, customer_name: undefined }));
                }}
                placeholder="e.g. Acme Corporation"
                required
                value={form.customer_name}
              />
              <span className="um-customer-field-hint" id="customer-name-hint">
                Up to 100 characters.
              </span>
              {fieldErrors.customer_name && (
                <span className="um-customer-field-error" id="customer-name-error">
                  {fieldErrors.customer_name}
                </span>
              )}
            </label>
            <label className="um-customer-form-field">
              <span>Payment terms <span aria-hidden="true">*</span></span>
              <input
                aria-describedby={fieldErrors.terms ? "customer-terms-hint customer-terms-error" : "customer-terms-hint"}
                aria-invalid={Boolean(fieldErrors.terms)}
                onChange={(event) => {
                  setForm({ ...form, terms: event.target.value });
                  setFieldErrors((current) => ({ ...current, terms: undefined }));
                }}
                maxLength={20}
                placeholder="COD, 30D, 45D"
                required
                type="text"
                value={form.terms}
              />
              <span className="um-customer-field-hint" id="customer-terms-hint">
                Use an allowed payment term.
              </span>
              {fieldErrors.terms && (
                <span className="um-customer-field-error" id="customer-terms-error">
                  {fieldErrors.terms}
                </span>
              )}
            </label>
            <label className="um-customer-form-field">
              <span>Address <span aria-hidden="true">*</span></span>
              <input
                aria-describedby={fieldErrors.customer_address ? "customer-address-hint customer-address-error" : "customer-address-hint"}
                aria-invalid={Boolean(fieldErrors.customer_address)}
                maxLength={200}
                onChange={(event) => {
                  setForm({ ...form, customer_address: event.target.value });
                  setFieldErrors((current) => ({ ...current, customer_address: undefined }));
                }}
                placeholder="Street, city"
                required
                value={form.customer_address}
              />
              <span className="um-customer-field-hint" id="customer-address-hint">
                Up to 200 characters.
              </span>
              {fieldErrors.customer_address && (
                <span className="um-customer-field-error" id="customer-address-error">
                  {fieldErrors.customer_address}
                </span>
              )}
            </label>
          </div>
          <div className="um-customer-form-footer">
            <button className="um-customer-form-submit" disabled={saving} type="submit">
              {saving ? "Saving…" : form.mode === "create" ? "Save customer" : "Save changes"}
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
          {canAddCustomer && (
            <button className="um-customer-add" onClick={openCreateForm} type="button">
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Customer
            </button>
          )}
        </div>
      </div>

      {successMessage && <p className="um-customer-success" role="status">{successMessage}</p>}
      {actionError && <p className="msg" role="alert">{actionError}</p>}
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
                        {(customer.status === "Active" || customer.status === undefined) &&
                          canEditCustomer && (
                            <button
                              aria-label={`Edit ${customer.customer_name}`}
                              className="um-action um-action-edit"
                              onClick={() => openEditForm(customer)}
                              type="button"
                            >
                              Edit
                            </button>
                          )}
                        {!customer.is_deleted && canDeleteCustomer && (
                          <button
                            aria-label={`Delete ${customer.customer_name}`}
                            className="um-action um-action-block um-action-no-hover"
                            disabled={transitioningCustomerId !== null}
                            onClick={() => void transitionCustomer(customer, "delete")}
                            type="button"
                          >
                            {transitioningCustomerId === customer.customer_id ? "Deleting…" : "Delete"}
                          </button>
                        )}
                        {customer.is_deleted === true && canRestoreCustomer && (
                          <button
                            aria-label={`Restore ${customer.customer_name}`}
                            className="um-action um-action-unblock um-action-no-hover"
                            disabled={transitioningCustomerId !== null}
                            onClick={() => void transitionCustomer(customer, "restore")}
                            type="button"
                          >
                            {transitioningCustomerId === customer.customer_id ? "Restoring…" : "Restore"}
                          </button>
                        )}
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
