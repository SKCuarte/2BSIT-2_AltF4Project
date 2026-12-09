
"use client";

import { useEffect, useState } from "react";
import {
  filterSalesByStatus,
  filterSales,
  getSalesStatusCounts,
  SALES_LIST_COLUMNS,
  type SaleListItem,
  type SalesStatusFilter,
} from "@/lib/sales-list";
import {
  formatProductPrice,
  getManilaBusinessDate,
} from "@/lib/product-list";

type SalesRole = "User" | "Admin" | "Superadmin";

type SaleOptions = {
  customers: { customer_id: string; customer_name: string }[];
  employees: { employee_id: string; employee_name: string }[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSalesResponse(value: unknown): value is { sales: SaleListItem[] } {
  return isRecord(value) &&
    Array.isArray(value.sales) &&
    value.sales.every((sale) =>
      isRecord(sale) &&
      typeof sale.trans_no === "string" &&
      (typeof sale.sales_date === "string" || sale.sales_date === null) &&
      (typeof sale.customer_id === "string" || sale.customer_id === null) &&
      typeof sale.customer_name === "string" &&
      (typeof sale.employee_id === "string" || sale.employee_id === null) &&
      typeof sale.employee_name === "string" &&
      (typeof sale.total === "string" || sale.total === null) &&
      (sale.status === "Active" || sale.status === "Inactive") &&
      typeof sale.stamp === "string"
    );
}

function isSaleOptionsResponse(value: unknown): value is SaleOptions {
  return isRecord(value) &&
    Array.isArray(value.customers) &&
    value.customers.every((customer) =>
      isRecord(customer) &&
      typeof customer.customer_id === "string" &&
      typeof customer.customer_name === "string"
    ) &&
    Array.isArray(value.employees) &&
    value.employees.every((employee) =>
      isRecord(employee) &&
      typeof employee.employee_id === "string" &&
      typeof employee.employee_name === "string"
    );
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

export function SalesList({
  role,
  canAddSale,
}: {
  role: SalesRole;
  canAddSale: boolean;
}) {
  const [sales, setSales] = useState<SaleListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SalesStatusFilter>("active");
  const [newSaleOpen, setNewSaleOpen] = useState(false);
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [saleOptions, setSaleOptions] = useState<SaleOptions | null>(null);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState("");
  const [selectedEmployee, setSelectedEmployee] = useState("");
  const [salesDate, setSalesDate] = useState("");

  function openNewSale() {
    setSalesDate(getManilaBusinessDate());
    setSelectedCustomer("");
    setSelectedEmployee("");
    setSaveError("");
    setSaveSuccess("");
    setOptionsError("");
    setNewSaleOpen(true);
  }

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadSales() {
      setLoading(true);
      setErrorMessage("");

      try {
        const response = await fetch("/api/sales", {
          signal: controller.signal,
          cache: "no-store",
        });
        const result: unknown = await response.json();

        if (cancelled) return;

        if (!response.ok) {
          setSales([]);
          setErrorMessage(
            response.status === 401
              ? "Sign in to view sales."
              : response.status === 403
                ? "You do not have access to sales records."
                : isErrorResponse(result)
                  ? result.error
                  : "Unable to load sales. Please try again."
          );
          return;
        }

        if (!isSalesResponse(result)) {
          setSales([]);
          setErrorMessage("The sales list response was invalid. Please try again.");
          return;
        }

        setSales(result.sales);
      } catch {
        if (!cancelled) {
          setSales([]);
          setErrorMessage("Unable to load sales. Please check your connection and try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadSales();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [refreshVersion]);

  useEffect(() => {
    if (!newSaleOpen) return;

    let cancelled = false;
    const controller = new AbortController();

    async function loadOptions() {
      setOptionsLoading(true);
      setOptionsError("");
      setSaleOptions(null);

      try {
        const response = await fetch("/api/sales/options", {
          signal: controller.signal,
          cache: "no-store",
        });
        const result: unknown = await response.json();

        if (cancelled) return;

        if (!response.ok) {
          setOptionsError(
            isErrorResponse(result)
              ? result.error
              : "Unable to load customers and employees. Please try again."
          );
          return;
        }

        if (!isSaleOptionsResponse(result)) {
          setOptionsError("The sale options response was invalid. Please try again.");
          return;
        }

        setSaleOptions(result);
      } catch {
        if (!cancelled) {
          setOptionsError(
            "Unable to load customers and employees. Please check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setOptionsLoading(false);
      }
    }

    void loadOptions();

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [newSaleOpen]);

  async function saveSale() {
    setSaveError("");
    setSaveSuccess("");

    if (!salesDate) {
      setSaveError("Please select a Sales Date.");
      return;
    }

    if (!selectedCustomer) {
      setSaveError("Please select a Customer.");
      return;
    }

    if (!selectedEmployee) {
      setSaveError("Please select an Employee.");
      return;
    }

    if (!saleOptions || optionsLoading) {
      setSaveError("Customer and employee options are not ready. Please try again.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/sales", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sales_date: salesDate,
          customer_id: selectedCustomer,
          employee_id: selectedEmployee,
        }),
      });

      const result: unknown = await response.json();

      if (!response.ok) {
        setSaveError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this sale. Please try again."
        );
        return;
      }

      if (
        !isRecord(result) ||
        !isRecord(result.sale) ||
        typeof result.sale.trans_no !== "string" ||
        !/^TR\d{6}$/.test(result.sale.trans_no)
      ) {
        setSaveError("The saved sale response was invalid. Please refresh the list.");
        return;
      }

      setSaveSuccess(`Sale ${result.sale.trans_no} saved.`);
      setNewSaleOpen(false);
      setStatusFilter("active");
      setRefreshVersion((current) => current + 1);
    } catch {
      setSaveError("Unable to save this sale. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";

  const searchedSales = filterSales(sales, search);
  const counts = getSalesStatusCounts(searchedSales);
  const visibleSales = filterSalesByStatus(
    searchedSales,
    canViewAdministrativeFields ? statusFilter : "active"
  );

  return (
    <section aria-labelledby="sales-list-heading">
      {newSaleOpen && (
        <>
          <button
            className="um-customer-back"
            onClick={() => setNewSaleOpen(false)}
            type="button"
          >
            <span aria-hidden="true">←</span>
            Back to Sales List
          </button>

          <section
            aria-labelledby="new-sale-heading"
            className="um-customer-form-panel"
          >
            <div className="um-customer-form-heading">
              <div>
                <h3 id="new-sale-heading">New Sale</h3>
                <p>Enter the sale header information.</p>
              </div>
            </div>

            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Transaction No.</span>
                <input
                  aria-label="Transaction No."
                  readOnly
                  type="text"
                  value="Auto-generated on save"
                />
              </label>

              <label className="um-customer-form-field">
                <span>Sales Date</span>
                <input
                  aria-label="Sales Date"
                  onChange={(event) => setSalesDate(event.target.value)}
                  required
                  type="date"
                  value={salesDate}
                />
              </label>

              <label className="um-customer-form-field">
                <span>Customer</span>
                <select
                  aria-label="Customer"
                  disabled={optionsLoading || !saleOptions}
                  onChange={(event) => setSelectedCustomer(event.target.value)}
                  required
                  value={selectedCustomer}
                >
                  <option value="">
                    {optionsLoading ? "Loading customers…" : "Select a customer"}
                  </option>
                  {saleOptions?.customers.map((customer) => (
                    <option
                      key={customer.customer_id}
                      value={customer.customer_id}
                    >
                      {customer.customer_id} — {customer.customer_name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="um-customer-form-field">
                <span>Employee (Salesperson)</span>
                <select
                  aria-label="Employee (Salesperson)"
                  disabled={optionsLoading || !saleOptions}
                  onChange={(event) => setSelectedEmployee(event.target.value)}
                  required
                  value={selectedEmployee}
                >
                  <option value="">
                    {optionsLoading ? "Loading employees…" : "Select a salesperson"}
                  </option>
                  {saleOptions?.employees.map((employee) => (
                    <option
                      key={employee.employee_id}
                      value={employee.employee_id}
                    >
                      {employee.employee_id} — {employee.employee_name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {saveError && <p className="msg" role="alert">{saveError}</p>}
            {optionsError && <p className="msg" role="alert">{optionsError}</p>}

            <div className="um-customer-form-footer">
              <button
                className="um-customer-form-cancel"
                onClick={() => setNewSaleOpen(false)}
                type="button"
              >
                Cancel
              </button>

              <button
                className="um-customer-form-submit"
                disabled={
                  saving ||
                  optionsLoading ||
                  !saleOptions ||
                  !salesDate ||
                  !selectedCustomer ||
                  !selectedEmployee
                }
                onClick={saveSale}
                type="button"
              >
                {saving ? "Saving…" : "Save Sale"}
              </button>
            </div>
          </section>
        </>
      )}

      <div className="um-directory-heading">
        <h2 id="sales-list-heading">Sales List</h2>

        <div className="um-customer-filter-actions">
          {canViewAdministrativeFields && (
            <div
              aria-label="Filter sales by status"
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
              Search sales by transaction number, date, customer, employee, status, or stamp
            </span>
            <input
              aria-label="Search sales"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search sales..."
              type="search"
              value={search}
            />
          </label>

          {canAddSale && (
            <button
              className="um-customer-add"
              onClick={openNewSale}
              type="button"
            >
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              New Sale
            </button>
          )}
        </div>
      </div>

      {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}
      {saveSuccess && <p className="msg" role="status">{saveSuccess}</p>}

      <div className="um-table-wrap">
        <table aria-label="Sales list" className="um-table">
          <thead>
            <tr>
              {SALES_LIST_COLUMNS.map((column) => (
                <th key={column.key} scope="col">{column.label}</th>
              ))}
            </tr>
          </thead>

          <tbody>
            {loading ? (
              <tr>
                <td className="um-state" colSpan={SALES_LIST_COLUMNS.length}>
                  Loading sales…
                </td>
              </tr>
            ) : errorMessage ? (
              <tr>
                <td className="um-state" colSpan={SALES_LIST_COLUMNS.length}>
                  Sales list unavailable.
                </td>
              </tr>
            ) : visibleSales.length === 0 ? (
              <tr>
                <td className="um-state" colSpan={SALES_LIST_COLUMNS.length}>
                  {search.trim()
                    ? "No sales match your search."
                    : "No sales found."}
                </td>
              </tr>
            ) : (
              visibleSales.map((sale) => (
                <tr key={sale.trans_no}>
                  <td><code>{sale.trans_no}</code></td>
                  <td>{sale.sales_date ?? "—"}</td>
                  <td>
                    {sale.customer_name || sale.customer_id || "—"}
                    {sale.customer_name && sale.customer_id && (
                      <small> {sale.customer_id}</small>
                    )}
                  </td>
                  <td>
                    {sale.employee_name || sale.employee_id || "—"}
                    {sale.employee_name && sale.employee_id && (
                      <small> {sale.employee_id}</small>
                    )}
                  </td>
                  <td>{formatProductPrice(sale.total)}</td>
                  <td>
                    <span className={`um-status um-status-${sale.status.toLowerCase()}`}>
                      <span aria-hidden="true" className="um-status-dot" />
                      {sale.status}
                    </span>
                  </td>
                  <td>{sale.stamp || "—"}</td>
                  <td>—</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
