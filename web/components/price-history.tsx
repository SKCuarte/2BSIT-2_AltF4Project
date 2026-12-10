"use client";

import { useEffect, useState, type FormEvent } from "react";
import { formatProductPrice, type ProductListItem } from "@/lib/product-list";

type PriceHistoryFilter = "active" | "inactive" | "all";

type PriceHistoryRecord = {
  effdate: string;
  unitprice: string;
  is_deleted: boolean;
  stamp?: string | null;
};

type PriceHistoryForm = {
  mode: "add" | "edit";
  oldEffdate: string | null;
  effdate: string;
  unitprice: string;
};

type PriceHistoryFieldErrors = Partial<
  Record<"effdate" | "unitprice", string>
>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isPriceHistoryResponse(
  value: unknown,
  showStamp: boolean
): value is { records: PriceHistoryRecord[] } {
  return isRecord(value) &&
    Array.isArray(value.records) &&
    value.records.every((record) =>
      isRecord(record) &&
      typeof record.effdate === "string" &&
      typeof record.unitprice === "string" &&
      typeof record.is_deleted === "boolean" &&
      (showStamp
        ? typeof record.stamp === "string" || record.stamp === null
        : !("stamp" in record))
    );
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

function isFieldErrorResponse(value: unknown): value is {
  fieldErrors: PriceHistoryFieldErrors;
} {
  return isRecord(value) &&
    isRecord(value.fieldErrors) &&
    Object.entries(value.fieldErrors).every(([field, message]) =>
      (field === "effdate" || field === "unitprice") &&
      typeof message === "string"
    );
}

export function PriceHistory({
  product,
  role,
  canAddPrice,
  canEditPrice,
  canDeletePrice,
  canRestorePrice,
  onClose,
  onChanged,
}: {
  product: ProductListItem;
  role: "User" | "Admin" | "Superadmin";
  canAddPrice: boolean;
  canEditPrice: boolean;
  canDeletePrice: boolean;
  canRestorePrice: boolean;
  onClose: () => void;
  onChanged: () => void;
}) {
  const showStamp = role === "Admin" || role === "Superadmin";
  const [status, setStatus] = useState<PriceHistoryFilter>("active");
  const [records, setRecords] = useState<PriceHistoryRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [form, setForm] = useState<PriceHistoryForm | null>(null);
  const [fieldErrors, setFieldErrors] = useState<PriceHistoryFieldErrors>({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [transitioningDate, setTransitioningDate] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadHistory() {
      setLoading(true);
      setErrorMessage("");
      try {
        const response = await fetch(
          `/api/products/${encodeURIComponent(product.product_id)}/price-history?status=${status}`,
          { signal: controller.signal, cache: "no-store" }
        );
        const result: unknown = await response.json();
        if (cancelled) return;

        if (!response.ok) {
          setRecords([]);
          setErrorMessage(
            isErrorResponse(result)
              ? result.error
              : "Unable to load Price History. Please try again."
          );
          return;
        }
        if (!isPriceHistoryResponse(result, showStamp)) {
          setRecords([]);
          setErrorMessage("The Price History response was invalid. Please try again.");
          return;
        }
        setRecords([...result.records].sort((left, right) =>
          right.effdate.localeCompare(left.effdate)
        ));
      } catch {
        if (!cancelled) {
          setRecords([]);
          setErrorMessage(
            "Unable to load Price History. Please check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadHistory();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [product.product_id, status, refreshVersion, showStamp]);

  function openAddForm() {
    setForm({ mode: "add", oldEffdate: null, effdate: "", unitprice: "" });
    setFieldErrors({});
    setFormError("");
  }

  function openEditForm(record: PriceHistoryRecord) {
    setForm({
      mode: "edit",
      oldEffdate: record.effdate,
      effdate: record.effdate,
      unitprice: record.unitprice,
    });
    setFieldErrors({});
    setFormError("");
  }

  async function savePrice(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;

    setSaving(true);
    setFieldErrors({});
    setFormError("");
    try {
      const base = `/api/products/${encodeURIComponent(product.product_id)}/price-history`;
      const response = await fetch(
        form.mode === "add"
          ? base
          : `${base}/${encodeURIComponent(form.oldEffdate ?? "")}`,
        {
          method: form.mode === "add" ? "POST" : "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            effdate: form.effdate,
            unitprice: form.unitprice,
          }),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        if (isFieldErrorResponse(result)) setFieldErrors(result.fieldErrors);
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this Price History record. Please try again."
        );
        return;
      }
      if (!isRecord(result) || result.success !== true) {
        setFormError("The Price History response was invalid. Please refresh the list.");
        return;
      }

      setForm(null);
      setRefreshVersion((current) => current + 1);
      onChanged();
    } catch {
      setFormError(
        "Unable to save this Price History record. Please check your connection and try again."
      );
    } finally {
      setSaving(false);
    }
  }

  async function transitionRecord(
    record: PriceHistoryRecord,
    operation: "delete" | "restore"
  ) {
    const confirmation = operation === "delete"
      ? `Delete the price effective ${record.effdate}? The record will remain in history.`
      : `Restore the price effective ${record.effdate}?`;
    if (!window.confirm(confirmation)) return;

    setTransitioningDate(record.effdate);
    setErrorMessage("");
    try {
      const response = await fetch(
        `/api/products/${encodeURIComponent(product.product_id)}/price-history/${encodeURIComponent(record.effdate)}`,
        {
          method: operation === "delete" ? "DELETE" : "PATCH",
          ...(operation === "restore"
            ? {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ is_deleted: false }),
              }
            : {}),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        setErrorMessage(
          isErrorResponse(result)
            ? result.error
            : `Unable to ${operation} this Price History record. Please try again.`
        );
        return;
      }
      if (!isRecord(result) || result.success !== true) {
        setErrorMessage("The Price History response was invalid. Please refresh the list.");
        return;
      }

      setRefreshVersion((current) => current + 1);
      onChanged();
    } catch {
      setErrorMessage(
        `Unable to ${operation} this Price History record. Please check your connection and try again.`
      );
    } finally {
      setTransitioningDate(null);
    }
  }

  return (
    <div className="um-overlay">
      <section
        aria-labelledby="price-history-heading"
        aria-modal="true"
        className="um-modal um-modal-price-history"
        role="dialog"
      >
        <div className="um-modal-heading">
          <div>
            <h2 id="price-history-heading">Price History: {product.product_id}</h2>
            <p className="sub">
              {product.product_name || "Unnamed product"} · {product.unit || "—"}
            </p>
            <p className="price-history-current">
              <strong>Current Price: {formatProductPrice(product.unit_price)}</strong>
            </p>
          </div>
          <button
            className="ghost"
            disabled={saving || transitioningDate !== null}
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>

        <div className="price-history-toolbar">
          <div aria-label="Filter Price History by status" className="um-customer-tabs" role="group">
            {(["active", "inactive", "all"] as const).map((filter) => (
              <button
                aria-pressed={status === filter}
                className={`um-customer-tab${status === filter ? " um-customer-tab-active" : ""}`}
                key={filter}
                onClick={() => setStatus(filter)}
                type="button"
              >
                {filter[0].toUpperCase() + filter.slice(1)}
              </button>
            ))}
          </div>
          {canAddPrice && (
            <button
              className="um-customer-add"
              disabled={saving}
              onClick={openAddForm}
              type="button"
            >
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Price
            </button>
          )}
        </div>

        {form && (
          <form className="price-history-form" onSubmit={savePrice}>
            <h3>{form.mode === "add" ? "Add Price" : "Edit Price"}</h3>
            {formError && <p className="um-customer-form-error" role="alert">{formError}</p>}
            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Effective Date <span aria-hidden="true">*</span></span>
                <input
                  aria-invalid={Boolean(fieldErrors.effdate)}
                  autoFocus
                  onChange={(event) => {
                    setForm({ ...form, effdate: event.target.value });
                    setFieldErrors((current) => ({ ...current, effdate: undefined }));
                  }}
                  required
                  type="date"
                  value={form.effdate}
                />
                {fieldErrors.effdate && (
                  <span className="um-customer-field-error">{fieldErrors.effdate}</span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Unit Price <span aria-hidden="true">*</span></span>
                <input
                  aria-invalid={Boolean(fieldErrors.unitprice)}
                  inputMode="decimal"
                  max="99999999.99"
                  min="0.01"
                  onChange={(event) => {
                    setForm({ ...form, unitprice: event.target.value });
                    setFieldErrors((current) => ({ ...current, unitprice: undefined }));
                  }}
                  placeholder="0.00"
                  required
                  step="0.01"
                  type="number"
                  value={form.unitprice}
                />
                {fieldErrors.unitprice && (
                  <span className="um-customer-field-error">{fieldErrors.unitprice}</span>
                )}
              </label>
            </div>
            <div className="um-customer-form-footer">
              <button className="um-customer-form-submit" disabled={saving} type="submit">
                {saving ? "Saving…" : "Save price"}
              </button>
              <button
                className="um-customer-form-cancel"
                disabled={saving}
                onClick={() => setForm(null)}
                type="button"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}
        {loading ? (
          <div className="um-customer-empty" role="status">Loading Price History…</div>
        ) : errorMessage ? (
          <div className="um-customer-empty" role="status">Price History unavailable.</div>
        ) : records.length === 0 ? (
          <div className="um-customer-empty">No {status === "all" ? "" : `${status} `}price records found.</div>
        ) : (
          <div className="um-table-wrap">
            <table className="um-table price-history-table">
              <thead>
                <tr>
                  <th scope="col">Effective Date</th>
                  <th scope="col">Unit Price</th>
                  <th scope="col">Status</th>
                  {showStamp && <th scope="col">Stamp</th>}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record.effdate}>
                    <td>{record.effdate}</td>
                    <td>{formatProductPrice(record.unitprice)}</td>
                    <td>
                      <span className={`um-status ${record.is_deleted ? "um-status-inactive" : "um-status-active"}`}>
                        <span aria-hidden="true" className="um-status-dot" />
                        {record.is_deleted ? "Inactive" : "Active"}
                      </span>
                    </td>
                    {showStamp && <td>{record.stamp || "—"}</td>}
                    <td>
                      <div aria-label={`Actions for price effective ${record.effdate}`} className="um-actions">
                        {!record.is_deleted && canEditPrice && (
                          <button
                            className="um-action um-action-edit um-action-no-hover"
                            disabled={transitioningDate !== null || saving}
                            onClick={() => openEditForm(record)}
                            type="button"
                          >
                            Edit
                          </button>
                        )}
                        {record.is_deleted ? (
                          canRestorePrice && (
                            <button
                              className="um-action um-action-restore um-action-no-hover"
                              disabled={transitioningDate !== null || saving}
                              onClick={() => void transitionRecord(record, "restore")}
                              type="button"
                            >
                              {transitioningDate === record.effdate ? "Restoring…" : "Restore"}
                            </button>
                          )
                        ) : (
                          canDeletePrice && (
                            <button
                              className="um-action um-action-block um-action-no-hover"
                              disabled={transitioningDate !== null || saving}
                              onClick={() => void transitionRecord(record, "delete")}
                              type="button"
                            >
                              {transitioningDate === record.effdate ? "Deleting…" : "Delete"}
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="price-history-role-note">
          Prices are ordered by Effective Date, newest first.
        </p>
      </section>
    </div>
  );
}
