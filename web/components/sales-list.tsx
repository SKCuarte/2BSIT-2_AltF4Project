
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  filterSalesByStatus,
  filterSales,
  getSalesStatusCounts,
  SALES_LIST_COLUMNS,
  type SaleListItem,
  type SalesStatusFilter,
} from "@/lib/sales-list";
import { formatProductPrice } from "@/lib/product-list";
import { SalesDetails } from "@/components/sales-details";

type SalesRole = "User" | "Admin" | "Superadmin";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSalesResponse(
  value: unknown,
  showAdministrativeFields: boolean
): value is { sales: SaleListItem[] } {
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
      !("stamp" in sale) &&
      (showAdministrativeFields
        ? sale.status === "Active" || sale.status === "Inactive"
        : !("status" in sale))
    );
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

export function SalesList({
  role,
  canAddSale,
  canEditSale,
  canDeleteSale,
  canViewSaleDetail,
  canAddSaleDetail,
  canEditSaleDetail,
  canDeleteSaleDetail,
}: {
  role: SalesRole;
  canAddSale: boolean;
  canEditSale: boolean;
  canDeleteSale: boolean;
  canViewSaleDetail: boolean;
  canAddSaleDetail: boolean;
  canEditSaleDetail: boolean;
  canDeleteSaleDetail: boolean;
}) {
  const router = useRouter();
  const [sales, setSales] = useState<SaleListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<SalesStatusFilter>("active");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [selectedSale, setSelectedSale] = useState<SaleListItem | null>(null);
  const [deletingSale, setDeletingSale] = useState(false);
  const [actionError, setActionError] = useState("");

  function openNewSale() {
    router.push("/dashboard/sales/new");
  }

  function openEditSale(sale: SaleListItem) {
    router.push(`/dashboard/sales/${encodeURIComponent(sale.trans_no)}/edit`);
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

        if (!isSalesResponse(
          result,
          role === "Admin" || role === "Superadmin"
        )) {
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
  }, [refreshVersion, role]);

  async function deleteSale(transNo: string) {
    setActionError("");
    setDeletingSale(true);
    try {
      const response = await fetch(`/api/sales/${encodeURIComponent(transNo)}`, {
        method: "DELETE",
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        setActionError(
          isErrorResponse(result)
            ? result.error
            : "Unable to delete this sale. Please try again."
        );
        return;
      }
      if (!isRecord(result) || result.success !== true) {
        setActionError("The deleted sale response was invalid. Please refresh the list.");
        return;
      }
      setRefreshVersion((current) => current + 1);
    } catch {
      setActionError("Unable to delete this sale. Please check your connection and try again.");
    } finally {
      setDeletingSale(false);
    }
  }

  const canViewAdministrativeFields =
    role === "Admin" || role === "Superadmin";

  const searchedSales = filterSales(sales, search);
  const counts = getSalesStatusCounts(searchedSales);
  const visibleSales = canViewAdministrativeFields
    ? filterSalesByStatus(searchedSales, statusFilter)
    : searchedSales;

  return (
    <section aria-labelledby="sales-list-heading">
      {selectedSale && (
        <SalesDetails
          sale={selectedSale}
          role={role}
          canAddSaleDetail={canAddSaleDetail}
          canEditSaleDetail={canEditSaleDetail}
          canDeleteSaleDetail={canDeleteSaleDetail}
          onClose={() => setSelectedSale(null)}
          onChanged={() => setRefreshVersion((current) => current + 1)}
        />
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
              Search sales by transaction number, date, customer, or employee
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
      {actionError && <p className="msg" role="alert">{actionError}</p>}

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
                    <div
                      aria-label={`Actions for Sale ${sale.trans_no}`}
                      className="um-actions"
                    >
                      {canViewSaleDetail && (
                        <button
                          aria-label={`Details for ${sale.trans_no}`}
                          className="um-action"
                          onClick={() => {
                            setSelectedSale(sale);
                          }}
                          type="button"
                        >
                          Details
                        </button>
                      )}
                      {canEditSale && sale.status !== "Inactive" && (
                        <button
                          aria-label={`Edit ${sale.trans_no}`}
                          className="um-action"
                          disabled={deletingSale}
                          onClick={() => openEditSale(sale)}
                          type="button"
                        >
                          Edit
                        </button>
                      )}
                      {canDeleteSale && sale.status !== "Inactive" && (
                        <button
                          aria-label={`Delete ${sale.trans_no}`}
                          className="um-action um-action-block"
                          disabled={deletingSale}
                          onClick={() => {
                            if (
                              window.confirm(
                                "Mark this sale as inactive? Its line items will remain in history."
                              )
                            ) {
                              void deleteSale(sale.trans_no);
                            }
                          }}
                          type="button"
                        >
                          Delete
                        </button>
                      )}
                      {!canViewSaleDetail &&
                        !(canEditSale && sale.status !== "Inactive") &&
                        !(canDeleteSale && sale.status !== "Inactive") &&
                        "—"}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
