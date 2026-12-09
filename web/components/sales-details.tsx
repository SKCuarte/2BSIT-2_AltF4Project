"use client";

import { useEffect, useState } from "react";
import { formatProductPrice } from "@/lib/product-list";
import {
  filterSaleDetailsByStatus,
  getSaleDetailStatusCounts,
  parseSaleDetailQuantity,
  type SaleDetailStatusFilter,
} from "@/lib/sales-details";
import type { SaleListItem } from "@/lib/sales-list";

type SaleDetail = {
  product_id: string;
  product_name: string | null;
  unit: string | null;
  quantity: string;
  unit_price: string | null;
  price_effective_date: string | null;
  line_amount: string | null;
  status: "Active" | "Inactive";
  stamp?: string;
  product_active: boolean;
};

type SaleProductOption = {
  product_id: string;
  product_name: string;
  unit: string | null;
  unit_price: string | null;
  price_effective_date: string | null;
};

type SaleDetailsResponse = {
  sale: {
    trans_no: string;
    sales_date: string | null;
    status: "Active" | "Inactive";
  };
  details: SaleDetail[];
  products: SaleProductOption[];
  total: string | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSaleDetailsResponse(
  value: unknown,
  showStamp: boolean
): value is SaleDetailsResponse {
  return isRecord(value) &&
    isRecord(value.sale) &&
    typeof value.sale.trans_no === "string" &&
    (typeof value.sale.sales_date === "string" || value.sale.sales_date === null) &&
    (value.sale.status === "Active" || value.sale.status === "Inactive") &&
    Array.isArray(value.details) &&
    value.details.every((detail) =>
      isRecord(detail) &&
      typeof detail.product_id === "string" &&
      (typeof detail.product_name === "string" || detail.product_name === null) &&
      (typeof detail.unit === "string" || detail.unit === null) &&
      typeof detail.quantity === "string" &&
      (typeof detail.unit_price === "string" || detail.unit_price === null) &&
      (typeof detail.price_effective_date === "string" ||
        detail.price_effective_date === null) &&
      (typeof detail.line_amount === "string" || detail.line_amount === null) &&
      (detail.status === "Active" || detail.status === "Inactive") &&
      (showStamp
        ? typeof detail.stamp === "string"
        : !("stamp" in detail)) &&
      typeof detail.product_active === "boolean"
    ) &&
    Array.isArray(value.products) &&
    value.products.every((product) =>
      isRecord(product) &&
      typeof product.product_id === "string" &&
      typeof product.product_name === "string" &&
      (typeof product.unit === "string" || product.unit === null) &&
      (typeof product.unit_price === "string" || product.unit_price === null) &&
      (typeof product.price_effective_date === "string" ||
        product.price_effective_date === null)
    ) &&
    (typeof value.total === "string" || value.total === null);
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

export function SalesDetails({
  sale,
  role,
  canAddSaleDetail,
  canEditSaleDetail,
  canDeleteSaleDetail,
  canRestoreSaleDetail,
  onClose,
  onChanged,
}: {
  sale: SaleListItem;
  role: "User" | "Admin" | "Superadmin";
  canAddSaleDetail: boolean;
  canEditSaleDetail: boolean;
  canDeleteSaleDetail: boolean;
  canRestoreSaleDetail: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const [data, setData] = useState<SaleDetailsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [formOpen, setFormOpen] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [statusFilter, setStatusFilter] = useState<SaleDetailStatusFilter>("active");

  const canChangeSale = sale.status !== "Inactive";
  const showStamp = role === "Admin" || role === "Superadmin";

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadDetails() {
      setLoading(true);
      setErrorMessage("");

      try {
        const response = await fetch(
          `/api/sales/${encodeURIComponent(sale.trans_no)}/details`,
          { signal: controller.signal, cache: "no-store" }
        );
        const result: unknown = await response.json();

        if (cancelled) return;
        if (!response.ok) {
          setData(null);
          setErrorMessage(
            isErrorResponse(result)
              ? result.error
              : "Unable to load Sale Details. Please try again."
          );
          return;
        }
        if (!isSaleDetailsResponse(result, showStamp)) {
          setData(null);
          setErrorMessage("The Sale Details response was invalid. Please try again.");
          return;
        }

        setData(result);
      } catch {
        if (!cancelled) {
          setData(null);
          setErrorMessage(
            "Unable to load Sale Details. Please check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadDetails();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [sale.trans_no, refreshVersion, showStamp]);

  function startAdd() {
    setEditingProductId(null);
    setSelectedProductId("");
    setQuantity("");
    setErrorMessage("");
    setSuccessMessage("");
    setFormOpen(true);
  }

  function startEdit(detail: SaleDetail) {
    setEditingProductId(detail.product_id);
    setSelectedProductId(detail.product_id);
    setQuantity(detail.quantity);
    setErrorMessage("");
    setSuccessMessage("");
    setFormOpen(true);
  }

  async function saveDetail() {
    setErrorMessage("");
    setSuccessMessage("");

    if (!selectedProductId) {
      setErrorMessage("Please select a Product.");
      return;
    }
    if (!selectedProduct || selectedProduct.unit_price === null) {
      setErrorMessage(
        "No applicable historical price exists for this Product on the Sales Date."
      );
      return;
    }
    if (!parseSaleDetailQuantity(quantity)) {
      setErrorMessage(
        "Quantity must be greater than 0 and have no more than 2 decimal places."
      );
      return;
    }

    setSaving(true);
    try {
      const path =
        `/api/sales/${encodeURIComponent(sale.trans_no)}/details` +
        (editingProductId
          ? `/${encodeURIComponent(editingProductId)}`
          : "");
      const response = await fetch(path, {
        method: editingProductId ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_id: selectedProductId,
          quantity,
        }),
      });
      const result: unknown = await response.json();

      if (!response.ok) {
        setErrorMessage(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this Sale Detail. Please try again."
        );
        return;
      }

      setFormOpen(false);
      setSuccessMessage(
        editingProductId ? "Sale Detail updated." : "Sale Detail added."
      );
      setRefreshVersion((current) => current + 1);
      onChanged();
    } catch {
      setErrorMessage(
        "Unable to save this Sale Detail. Please check your connection and try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deleteDetail(productId: string) {
    setErrorMessage("");
    setSuccessMessage("");
    setDeleting(true);

    try {
      const response = await fetch(
        `/api/sales/${encodeURIComponent(sale.trans_no)}/details/${encodeURIComponent(productId)}`,
        { method: "DELETE" }
      );
      const result: unknown = await response.json();

      if (!response.ok) {
        setErrorMessage(
          isErrorResponse(result)
            ? result.error
            : "Unable to delete this Sale Detail. Please try again."
        );
        return;
      }

      setSuccessMessage("Sale Detail deleted.");
      setRefreshVersion((current) => current + 1);
      if (showStamp) setStatusFilter("inactive");
      onChanged();
    } catch {
      setErrorMessage(
        "Unable to delete this Sale Detail. Please check your connection and try again."
      );
    } finally {
      setDeleting(false);
    }
  }

  async function restoreDetail(productId: string) {
    setErrorMessage("");
    setSuccessMessage("");
    setRestoring(true);

    try {
      const response = await fetch(
        `/api/sales/${encodeURIComponent(sale.trans_no)}/details/${encodeURIComponent(productId)}`,
        { method: "PATCH" }
      );
      const result: unknown = await response.json();

      if (!response.ok) {
        setErrorMessage(
          isErrorResponse(result)
            ? result.error
            : "Unable to restore this Sale Detail. Please try again."
        );
        return;
      }
      if (!isRecord(result) || result.success !== true) {
        setErrorMessage("The restored Sale Detail response was invalid. Please refresh the list.");
        return;
      }

      setSuccessMessage("Sale Detail restored.");
      setRefreshVersion((current) => current + 1);
      setStatusFilter("active");
      onChanged();
    } catch {
      setErrorMessage(
        "Unable to restore this Sale Detail. Please check your connection and try again."
      );
    } finally {
      setRestoring(false);
    }
  }

  const currentDetail = editingProductId
    ? data?.details.find((detail) => detail.product_id === editingProductId)
    : undefined;
  const formProducts = [...(data?.products ?? [])];
  if (
    currentDetail &&
    !formProducts.some((product) => product.product_id === currentDetail.product_id)
  ) {
    formProducts.push({
      product_id: currentDetail.product_id,
      product_name: currentDetail.product_name ?? "",
      unit: currentDetail.unit,
      unit_price: currentDetail.unit_price,
      price_effective_date: currentDetail.price_effective_date,
    });
  }
  const selectedProduct = formProducts.find(
    (product) => product.product_id === selectedProductId
  );
  const canAdd = canChangeSale && canAddSaleDetail;
  const canEdit = canChangeSale && canEditSaleDetail;
  const canDelete = canChangeSale && canDeleteSaleDetail;
  const canRestore = canChangeSale && canRestoreSaleDetail;
  const detailCounts = getSaleDetailStatusCounts(data?.details ?? []);
  const visibleDetails = showStamp
    ? filterSaleDetailsByStatus(data?.details ?? [], statusFilter)
    : data?.details ?? [];

  return (
    <div
      className="um-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        aria-labelledby="sale-details-heading"
        aria-modal="true"
        className="um-modal um-modal-sales-details"
        role="dialog"
      >
        <header className="um-modal-heading">
          <div>
            <h2 id="sale-details-heading">
              Sale Details — {sale.trans_no}
            </h2>
            <p>
              Sales Date: {sale.sales_date ?? "Unavailable"} · Total:{" "}
              {formatProductPrice(data?.total ?? null)}
            </p>
          </div>
          <button
            aria-label="Close Sale Details"
            className="ghost sm"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </header>

        <div className="sales-details-toolbar">
          {showStamp && (
            <div
              aria-label="Filter Sale Details by status"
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
                  ({detailCounts[filter]})
                </button>
              ))}
            </div>
          )}
          {canAdd && (
            <button
              className="um-customer-add"
              disabled={loading || !data}
              onClick={startAdd}
              type="button"
            >
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Line
            </button>
          )}
        </div>

        {!canChangeSale && (
          <p role="status">This inactive Sale is read-only.</p>
        )}
        {loading && <p role="status">Loading Sale Details…</p>}
        {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}
        {successMessage && <p className="msg" role="status">{successMessage}</p>}

        {formOpen && data && (
          <section
            aria-label={editingProductId ? "Edit Sale Detail" : "Add Line Item"}
            className="price-history-form sales-line-form"
          >
            <header className="um-modal-heading">
              <div>
                <h3>{editingProductId ? "Edit Line Item" : "Add Line Item"}</h3>
                <p>Product and quantity</p>
              </div>
              <button
                aria-label="Close Add Line form"
                className="ghost sm"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                type="button"
              >
                ×
              </button>
            </header>
            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Transaction No.</span>
                <input readOnly type="text" value={sale.trans_no} />
              </label>
              <label className="um-customer-form-field">
                <span>Product</span>
                <select
                  aria-label="Product"
                  disabled={saving}
                  onChange={(event) => setSelectedProductId(event.target.value)}
                  required
                  value={selectedProductId}
                >
                  <option value="">Select a Product</option>
                  {formProducts.map((product) => (
                    <option key={product.product_id} value={product.product_id}>
                      {product.product_id} — {product.product_name}
                      {product.unit ? ` (${product.unit})` : ""}
                      {!data.products.some(
                        (active) => active.product_id === product.product_id
                      )
                        ? " (Inactive — existing line)"
                        : ""}
                    </option>
                  ))}
                </select>
              </label>

              <label className="um-customer-form-field">
                <span>Quantity</span>
                <input
                  aria-label="Quantity"
                  disabled={saving}
                  inputMode="decimal"
                  onChange={(event) => setQuantity(event.target.value)}
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={quantity}
                />
              </label>
            </div>

            <p>
              Current unit price as of sale date:{" "}
              {formatProductPrice(selectedProduct?.unit_price ?? null)}
            </p>
            {selectedProductId && selectedProduct?.unit_price === null && (
              <p role="alert">
                No applicable historical price exists for this Product on the Sales Date.
              </p>
            )}
            <div className="um-customer-form-footer">
              <button
                className="um-customer-form-cancel"
                disabled={saving}
                onClick={() => setFormOpen(false)}
                type="button"
              >
                Cancel
              </button>
              <button
                className="um-customer-form-submit"
                disabled={
                  saving ||
                  loading ||
                  !selectedProductId ||
                  !selectedProduct ||
                  selectedProduct.unit_price === null ||
                  !quantity.trim()
                }
                onClick={saveDetail}
                type="button"
              >
                {saving ? "Saving…" : editingProductId ? "Save Changes" : "Add Line"}
              </button>
            </div>
          </section>
        )}

        {data && (
          <div className="um-table-wrap">
            <table aria-label={`Sale Details for ${sale.trans_no}`} className="um-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Unit Price</th>
                  <th scope="col">Line Total</th>
                  <th scope="col">Status</th>
                  {showStamp && <th scope="col">Stamp</th>}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleDetails.length === 0 ? (
                  <tr>
                    <td className="um-state" colSpan={showStamp ? 7 : 6}>
                      {data.details.length === 0
                        ? "No Sale Details found."
                        : `No ${statusFilter} Sale Details found.`}
                    </td>
                  </tr>
                ) : visibleDetails.map((detail) => (
                  <tr key={detail.product_id}>
                    <td>
                      <code>{detail.product_id}</code>
                      {detail.product_name && <small> {detail.product_name}</small>}
                      {!detail.product_active && <small> (Inactive)</small>}
                    </td>
                    <td>{detail.quantity}</td>
                    <td>
                      {formatProductPrice(detail.unit_price)}
                      {detail.price_effective_date && (
                        <small> from {detail.price_effective_date}</small>
                      )}
                    </td>
                    <td>{formatProductPrice(detail.line_amount)}</td>
                    <td>{detail.status}</td>
                    {showStamp && <td>{detail.stamp || "—"}</td>}
                    <td>
                      {detail.status === "Inactive" ? (
                        canRestore ? (
                          <button
                            aria-label={`Restore ${detail.product_id}`}
                            className="um-action um-action-restore"
                            disabled={saving || deleting || restoring}
                            onClick={() => void restoreDetail(detail.product_id)}
                            type="button"
                          >
                            Restore
                          </button>
                        ) : "—"
                      ) : (
                        <>
                          {canEdit && (
                            <button
                              className="um-action"
                              disabled={saving || deleting || restoring}
                              onClick={() => startEdit(detail)}
                              type="button"
                            >
                              Edit
                            </button>
                          )}{" "}
                          {canDelete && (
                            <button
                              className="um-action um-action-block"
                              disabled={saving || deleting || restoring}
                              onClick={() => {
                                if (window.confirm("Mark this Sale Detail as inactive?")) {
                                  void deleteDetail(detail.product_id);
                                }
                              }}
                              type="button"
                            >
                              Delete
                            </button>
                          )}
                          {!canEdit && !canDelete && "—"}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
