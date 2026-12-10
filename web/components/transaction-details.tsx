"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { formatProductPrice, getManilaBusinessDate } from "@/lib/product-list";

type SaleDetail = {
  product_id: string;
  product_name: string | null;
  unit: string | null;
  quantity: string;
  unit_price: string | null;
  price_effective_date: string | null;
  line_amount: string | null;
  status: "Active" | "Inactive";
  product_active: boolean;
};

type SaleDetailsResponse = {
  sale: {
    trans_no: string;
    sales_date: string | null;
    status: "Active" | "Inactive";
  };
  details: SaleDetail[];
  total: string | null;
};

type PaymentHistoryResponse = {
  sale: {
    trans_no: string;
    sales_date: string | null;
    status: "Active" | "Inactive";
    customer_id: string | null;
    customer_name: string;
    payment_terms: string | null;
  };
  payments: {
    payment_id: string;
    payment_date: string | null;
    payment_amount: string | null;
    status: "Active" | "Inactive";
  }[];
  balance: {
    sale_total: string | null;
    total_active_payments: string | null;
    remaining_balance: string | null;
    unresolved_active_amount: boolean;
    unresolved_price_line_count: number;
  };
};

type PaymentStatusFilter = "active" | "inactive" | "all";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isSaleDetailsResponse(value: unknown): value is SaleDetailsResponse {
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
      typeof detail.product_active === "boolean"
    ) &&
    (typeof value.total === "string" || value.total === null);
}

function isPaymentHistoryResponse(value: unknown): value is PaymentHistoryResponse {
  return isRecord(value) &&
    isRecord(value.sale) &&
    typeof value.sale.trans_no === "string" &&
    (typeof value.sale.sales_date === "string" || value.sale.sales_date === null) &&
    (value.sale.status === "Active" || value.sale.status === "Inactive") &&
    (typeof value.sale.customer_id === "string" || value.sale.customer_id === null) &&
    typeof value.sale.customer_name === "string" &&
    (typeof value.sale.payment_terms === "string" || value.sale.payment_terms === null) &&
    Array.isArray(value.payments) &&
    value.payments.every((payment) =>
      isRecord(payment) &&
      typeof payment.payment_id === "string" &&
      (typeof payment.payment_date === "string" || payment.payment_date === null) &&
      (typeof payment.payment_amount === "string" || payment.payment_amount === null) &&
      (payment.status === "Active" || payment.status === "Inactive")
    ) &&
    isRecord(value.balance) &&
    (typeof value.balance.sale_total === "string" || value.balance.sale_total === null) &&
    (typeof value.balance.total_active_payments === "string" ||
      value.balance.total_active_payments === null) &&
    (typeof value.balance.remaining_balance === "string" ||
      value.balance.remaining_balance === null) &&
    typeof value.balance.unresolved_active_amount === "boolean" &&
    typeof value.balance.unresolved_price_line_count === "number" &&
    Number.isInteger(value.balance.unresolved_price_line_count) &&
    value.balance.unresolved_price_line_count >= 0;
}

function errorText(value: unknown, fallback: string) {
  return isRecord(value) && typeof value.error === "string"
    ? value.error
    : fallback;
}

export function TransactionDetails({
  transno,
  role,
}: {
  transno: string;
  role: "User" | "Admin" | "Superadmin";
}) {
  const [details, setDetails] = useState<SaleDetailsResponse | null>(null);
  const [history, setHistory] = useState<PaymentHistoryResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentDate, setPaymentDate] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");
  const [requestId, setRequestId] = useState("");
  const [saving, setSaving] = useState(false);
  const [paymentErrorMessage, setPaymentErrorMessage] = useState("");
  const [fieldErrors, setFieldErrors] = useState<
    Partial<Record<"payment_date" | "payment_amount", string>>
  >({});
  const [editingPaymentId, setEditingPaymentId] = useState<string | null>(null);
  const [deletingPaymentId, setDeletingPaymentId] = useState<string | null>(null);
  const [restoringPaymentId, setRestoringPaymentId] = useState<string | null>(null);
  const [paymentActionError, setPaymentActionError] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] =
    useState<PaymentStatusFilter>("all");

  const canManagePayments =
    (role === "Admin" || role === "Superadmin") &&
    history?.sale.status === "Active";
  const canRecordPayment = canManagePayments;
  const paymentCounts = {
    active: history?.payments.filter((payment) => payment.status === "Active").length ?? 0,
    inactive: history?.payments.filter((payment) => payment.status === "Inactive").length ?? 0,
    all: history?.payments.length ?? 0,
  };
  const visiblePayments = (history?.payments ?? []).filter((payment) =>
    paymentStatusFilter === "all" ||
    payment.status === (
      paymentStatusFilter === "active" ? "Active" : "Inactive"
    )
  );

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setErrorMessage("");
      try {
        const [detailsResponse, historyResponse] = await Promise.all([
          fetch(`/api/sales/${encodeURIComponent(transno)}/details`, {
            signal: controller.signal,
            cache: "no-store",
          }),
          fetch(`/api/sales/${encodeURIComponent(transno)}/payments`, {
            signal: controller.signal,
            cache: "no-store",
          }),
        ]);
        const [detailsResult, historyResult]: [unknown, unknown] =
          await Promise.all([detailsResponse.json(), historyResponse.json()]);
        if (cancelled) return;
        if (!detailsResponse.ok || !historyResponse.ok) {
          setDetails(null);
          setHistory(null);
          setErrorMessage(
            errorText(
              !detailsResponse.ok ? detailsResult : historyResult,
              "Unable to load transaction details. Please try again."
            )
          );
          return;
        }
        if (
          !isSaleDetailsResponse(detailsResult) ||
          !isPaymentHistoryResponse(historyResult) ||
          detailsResult.sale.trans_no !== transno ||
          historyResult.sale.trans_no !== transno
        ) {
          setDetails(null);
          setHistory(null);
          setErrorMessage("Transaction details returned an invalid response.");
          return;
        }
        setDetails(detailsResult);
        setHistory(historyResult);
      } catch {
        if (!cancelled) {
          setDetails(null);
          setHistory(null);
          setErrorMessage(
            "Unable to load transaction details. Check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [transno, refreshVersion]);

  function openPaymentModal() {
    setErrorMessage("");
    setPaymentErrorMessage("");
    setFieldErrors({});
    setEditingPaymentId(null);
    setPaymentDate(getManilaBusinessDate());
    setPaymentAmount("");
    setRequestId(window.crypto.randomUUID());
    setPaymentModalOpen(true);
  }

  function openEditPayment(payment: PaymentHistoryResponse["payments"][number]) {
    setErrorMessage("");
    setPaymentErrorMessage("");
    setFieldErrors({});
    setEditingPaymentId(payment.payment_id);
    setPaymentDate(payment.payment_date ?? getManilaBusinessDate());
    setPaymentAmount(payment.payment_amount ?? "");
    setRequestId("");
    setPaymentModalOpen(true);
  }

  function closePaymentModal() {
    setPaymentModalOpen(false);
    setEditingPaymentId(null);
  }

  async function recordPayment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if ((!editingPaymentId && !requestId) || saving) return;
    setPaymentErrorMessage("");
    setFieldErrors({});
    setSaving(true);
    try {
      const path = editingPaymentId
        ? `/api/sales/${encodeURIComponent(transno)}/payments/${encodeURIComponent(editingPaymentId)}`
        : `/api/sales/${encodeURIComponent(transno)}/payments`;
      const response = await fetch(
        path,
        {
          method: editingPaymentId ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            ...(!editingPaymentId ? { "Idempotency-Key": requestId } : {}),
          },
          body: JSON.stringify({
            payment_date: paymentDate,
            payment_amount: paymentAmount,
          }),
        }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        const responseFieldErrors =
          isRecord(result) && isRecord(result.fieldErrors)
            ? {
                ...(typeof result.fieldErrors.payment_date === "string"
                  ? { payment_date: result.fieldErrors.payment_date }
                  : {}),
                ...(typeof result.fieldErrors.payment_amount === "string"
                  ? { payment_amount: result.fieldErrors.payment_amount }
                  : {}),
              }
            : {};
        if (Object.keys(responseFieldErrors).length > 0) {
          setFieldErrors(responseFieldErrors);
        } else {
          setPaymentErrorMessage(
            errorText(
              result,
              editingPaymentId
                ? "Unable to update payment. Please try again."
                : "Unable to record payment. Please try again."
            )
          );
        }
        return;
      }
      setPaymentModalOpen(false);
      setSuccessMessage(editingPaymentId ? "Payment updated." : "Payment recorded.");
      setEditingPaymentId(null);
      setRequestId("");
      setRefreshVersion((current) => current + 1);
    } catch {
      setPaymentErrorMessage(
        editingPaymentId
          ? "Unable to confirm the payment update. Please refresh payment history."
          : "Unable to confirm payment recording. Retry safely or refresh payment history."
      );
    } finally {
      setSaving(false);
    }
  }

  async function deletePayment(paymentId: string) {
    setPaymentActionError("");
    setDeletingPaymentId(paymentId);
    try {
      const response = await fetch(
        `/api/sales/${encodeURIComponent(transno)}/payments/${encodeURIComponent(paymentId)}`,
        { method: "DELETE" }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        setPaymentActionError(
          errorText(result, "Unable to delete this payment. Please try again.")
        );
        return;
      }
      if (!isRecord(result) || result.success !== true) {
        setPaymentActionError(
          "The deleted payment response was invalid. Please refresh payment history."
        );
        return;
      }
      setSuccessMessage("Payment marked inactive.");
      setPaymentStatusFilter("inactive");
      setRefreshVersion((current) => current + 1);
    } catch {
      setPaymentActionError(
        "Unable to delete this payment. Please check your connection and try again."
      );
    } finally {
      setDeletingPaymentId(null);
    }
  }

  async function restorePayment(paymentId: string) {
    setPaymentActionError("");
    setRestoringPaymentId(paymentId);
    try {
      const response = await fetch(
        `/api/sales/${encodeURIComponent(transno)}/payments/${encodeURIComponent(paymentId)}`,
        { method: "PATCH" }
      );
      const result: unknown = await response.json();
      if (!response.ok) {
        setPaymentActionError(
          errorText(result, "Unable to restore this payment. Please try again.")
        );
        return;
      }
      if (!isRecord(result) || result.success !== true) {
        setPaymentActionError(
          "The restored payment response was invalid. Please refresh payment history."
        );
        return;
      }
      setSuccessMessage("Payment restored.");
      setPaymentStatusFilter("active");
      setRefreshVersion((current) => current + 1);
    } catch {
      setPaymentActionError(
        "Unable to restore this payment. Please check your connection and try again."
      );
    } finally {
      setRestoringPaymentId(null);
    }
  }

  return (
    <div className="transaction-details-page">
      <header className="transaction-page-header">
        <Link className="transaction-back-link" href="/dashboard/sales">
          <span aria-hidden="true">←</span>
          Back to Sales
        </Link>
        <div className="transaction-title-row">
          <div className="transaction-title-copy">
            <p className="transaction-eyebrow">Transaction</p>
            <p className="transaction-number">{transno}</p>
          </div>
          {details && (
            <span
              className={`um-status ${
                details.sale.status === "Active"
                  ? "um-status-active"
                  : "um-status-inactive"
              }`}
            >
              {details.sale.status}
            </span>
          )}
        </div>
      </header>

      {loading && <p className="transaction-feedback" role="status">Loading transaction details…</p>}
      {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}
      {successMessage && <p className="msg" role="status">{successMessage}</p>}

      {details && history && (
        <div className="transaction-sections">
          <section
            aria-labelledby="transaction-information-heading"
            className="transaction-section"
          >
            <header className="transaction-section-heading">
              <div>
                <h2 id="transaction-information-heading">Transaction Information</h2>
                <p>Customer and sale details</p>
              </div>
            </header>
            <dl className="transaction-info-grid">
              <div className="transaction-info-item">
                <dt>Transaction Number</dt>
                <dd><code>{details.sale.trans_no}</code></dd>
              </div>
              <div className="transaction-info-item">
                <dt>Sale Date</dt>
                <dd>{details.sale.sales_date ?? "—"}</dd>
              </div>
              <div className="transaction-info-item">
                <dt>Customer</dt>
                <dd>
                  {history.sale.customer_name || history.sale.customer_id || "—"}
                  {history.sale.customer_name && history.sale.customer_id &&
                    ` (${history.sale.customer_id})`}
                </dd>
              </div>
              <div className="transaction-info-item">
                <dt>Customer Payment Terms</dt>
                <dd>{history.sale.payment_terms ?? "—"}</dd>
              </div>
              <div className="transaction-info-item">
                <dt>Sale Status</dt>
                <dd>
                  <span
                    className={`um-status ${
                      details.sale.status === "Active"
                        ? "um-status-active"
                        : "um-status-inactive"
                    }`}
                  >
                    {details.sale.status}
                  </span>
                </dd>
              </div>
              <div className="transaction-info-item">
                <dt>Sale Total</dt>
                <dd className="transaction-info-total">
                  {formatProductPrice(history.balance.sale_total)}
                </dd>
              </div>
            </dl>
          </section>

          <section
            aria-labelledby="transaction-items-heading"
            className="transaction-section"
          >
            <header className="transaction-section-heading">
              <div>
                <h2 id="transaction-items-heading">Sales Items</h2>
                <p>Products and quantities on this transaction</p>
              </div>
            </header>
            <div className="um-table-wrap transaction-table-wrap">
              <table
                aria-label={`Sales items for ${transno}`}
                className="um-table transaction-table transaction-items-table"
              >
                <thead>
                  <tr>
                    <th scope="col">Product</th>
                    <th scope="col">Quantity</th>
                    <th scope="col">Unit Price</th>
                    <th scope="col">Subtotal</th>
                  </tr>
                </thead>
                <tbody>
                  {details.details.length === 0 ? (
                    <tr>
                      <td className="transaction-empty-state" colSpan={4}>
                        No sales items found for this transaction.
                      </td>
                    </tr>
                  ) : details.details.map((item) => (
                    <tr key={item.product_id}>
                      <td>
                        <code>{item.product_id}</code>
                        {item.product_name && <small> {item.product_name}</small>}
                        {!item.product_active && <small> (Inactive)</small>}
                      </td>
                      <td>{item.quantity}{item.unit ? ` ${item.unit}` : ""}</td>
                      <td>{formatProductPrice(item.unit_price)}</td>
                      <td>{formatProductPrice(item.line_amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section
            aria-labelledby="remaining-balance-heading"
            className="transaction-section transaction-balance-section"
          >
            <header className="transaction-section-heading">
              <div>
                <h2 id="remaining-balance-heading">Remaining Balance</h2>
                <p>Current payment position for this sale</p>
              </div>
            </header>
            <div className="transaction-balance-grid">
              <article className="transaction-balance-card">
                <h3>Sale Total</h3>
                <p>{formatProductPrice(history.balance.sale_total)}</p>
              </article>
              <article className="transaction-balance-card">
                <h3>Total Active Payments</h3>
                <p>{formatProductPrice(history.balance.total_active_payments)}</p>
              </article>
              <article className="transaction-balance-card transaction-balance-card-remaining">
                <h3>Remaining Balance</h3>
                <p>{formatProductPrice(history.balance.remaining_balance)}</p>
              </article>
            </div>
            {history.balance.unresolved_active_amount && (
              <p className="transaction-balance-note" role="status">
                Balance is unavailable because an active payment amount could not be calculated.
              </p>
            )}
            {history.balance.unresolved_price_line_count > 0 && (
              <p className="transaction-balance-note" role="status">
                Balance is unavailable because one or more sale details have no applicable historical price.
              </p>
            )}
          </section>

          <section
            aria-labelledby="payment-history-heading"
            className="transaction-section"
          >
            <header className="transaction-section-heading transaction-payment-heading">
              <div>
                <h2 id="payment-history-heading">Payment History</h2>
                <p>Payments linked to this transaction</p>
              </div>
              {canRecordPayment && (
                <button
                  className="um-customer-add"
                  disabled={loading}
                  onClick={openPaymentModal}
                  type="button"
                >
                  Record Payment
                </button>
              )}
            </header>
            <div className="transaction-payment-toolbar">
              <div
                aria-label="Filter payments by status"
                className="um-customer-tabs"
                role="group"
              >
                {(["active", "inactive", "all"] as const).map((filter) => (
                  <button
                    aria-pressed={paymentStatusFilter === filter}
                    className={`um-customer-tab${
                      paymentStatusFilter === filter ? " um-customer-tab-active" : ""
                    }`}
                    key={filter}
                    onClick={() => setPaymentStatusFilter(filter)}
                    type="button"
                  >
                    {filter === "all"
                      ? "All"
                      : filter[0].toUpperCase() + filter.slice(1)}{" "}
                    ({paymentCounts[filter]})
                  </button>
                ))}
              </div>
            </div>
            {paymentActionError && (
              <p className="msg" role="alert">{paymentActionError}</p>
            )}
            <div className="um-table-wrap transaction-table-wrap">
              <table
                aria-label={`Payment history for ${transno}`}
                className="um-table transaction-table transaction-payments-table"
              >
                <thead>
                  <tr>
                    <th scope="col">Payment ID</th>
                    <th scope="col">Payment Date</th>
                    <th scope="col">Payment Amount</th>
                    <th scope="col">Payment Status</th>
                    {canManagePayments && <th scope="col">Actions</th>}
                  </tr>
                </thead>
                <tbody>
                  {visiblePayments.length === 0 ? (
                    <tr>
                      <td
                        className="transaction-empty-state"
                        colSpan={canManagePayments ? 5 : 4}
                      >
                        {history.payments.length === 0
                          ? "No payments have been recorded for this transaction."
                          : `No ${paymentStatusFilter} payments for this transaction.`}
                      </td>
                    </tr>
                  ) : visiblePayments.map((payment) => (
                    <tr key={payment.payment_id}>
                      <td><code>{payment.payment_id}</code></td>
                      <td>{payment.payment_date ?? "—"}</td>
                      <td>{formatProductPrice(payment.payment_amount)}</td>
                      <td>
                        <span
                          className={`um-status ${
                            payment.status === "Active"
                              ? "um-status-active"
                              : "um-status-inactive"
                          }`}
                        >
                          {payment.status}
                        </span>
                      </td>
                      {canManagePayments && (
                        <td>
                          <div
                            aria-label={`Actions for Payment ${payment.payment_id}`}
                            className="um-actions"
                          >
                            {payment.status === "Inactive" ? (
                              <button
                                aria-label={`Restore payment ${payment.payment_id}`}
                                className="um-action um-action-restore"
                                disabled={Boolean(deletingPaymentId || restoringPaymentId || saving)}
                                onClick={() => void restorePayment(payment.payment_id)}
                                type="button"
                              >
                                Restore
                              </button>
                            ) : (
                              <>
                                <button
                                  aria-label={`Edit payment ${payment.payment_id}`}
                                  className="um-action"
                                  disabled={Boolean(deletingPaymentId || restoringPaymentId || saving)}
                                  onClick={() => openEditPayment(payment)}
                                  type="button"
                                >
                                  Edit
                                </button>
                                <button
                                  aria-label={`Delete payment ${payment.payment_id}`}
                                  className="um-action um-action-block"
                                  disabled={Boolean(deletingPaymentId || restoringPaymentId || saving)}
                                  onClick={() => {
                                    if (
                                      window.confirm(
                                        `Mark payment ${payment.payment_id} as inactive?`
                                      )
                                    ) {
                                      void deletePayment(payment.payment_id);
                                    }
                                  }}
                                  type="button"
                                >
                                  Delete
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {paymentModalOpen && (
        <div
          className="um-overlay"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !saving) {
              closePaymentModal();
            }
          }}
        >
          <section
            aria-labelledby="payment-modal-heading"
            aria-modal="true"
            className="um-modal transaction-payment-modal"
            role="dialog"
          >
            <header className="um-modal-heading transaction-payment-modal-heading">
              <div>
                <p className="transaction-eyebrow">Transaction {transno}</p>
                <h2 id="payment-modal-heading">
                  {editingPaymentId ? "Edit Payment" : "Record Payment"}
                </h2>
              </div>
              <button
                aria-label="Close Record Payment"
                className="ghost sm"
                disabled={saving}
                onClick={closePaymentModal}
                type="button"
              >
                Close
              </button>
            </header>
            <form className="transaction-payment-form" onSubmit={recordPayment}>
              <div className="transaction-payment-fields">
                <label className="um-customer-form-field">
                  <span>Payment Date</span>
                  <input
                    aria-label="Payment Date"
                    aria-invalid={Boolean(fieldErrors.payment_date)}
                    disabled={saving}
                    onChange={(event) => setPaymentDate(event.target.value)}
                    required
                    type="date"
                    value={paymentDate}
                  />
                  {fieldErrors.payment_date && (
                    <p className="msg" role="alert">{fieldErrors.payment_date}</p>
                  )}
                </label>
                <label className="um-customer-form-field">
                  <span>Payment Amount</span>
                  <input
                    aria-label="Payment Amount"
                    aria-invalid={Boolean(fieldErrors.payment_amount)}
                    disabled={saving}
                    inputMode="decimal"
                    max="99999999.99"
                    min="0.01"
                    onChange={(event) => setPaymentAmount(event.target.value)}
                    required
                    step="0.01"
                    type="number"
                    value={paymentAmount}
                  />
                  {fieldErrors.payment_amount && (
                    <p className="msg" role="alert">{fieldErrors.payment_amount}</p>
                  )}
                </label>
              </div>
              {paymentErrorMessage && (
                <p className="msg" role="alert">{paymentErrorMessage}</p>
              )}
              <div className="um-customer-form-footer transaction-payment-footer">
                <button
                  className="um-customer-form-cancel"
                  disabled={saving}
                  onClick={closePaymentModal}
                  type="button"
                >
                  Cancel
                </button>
                <button
                  className="um-customer-form-submit"
                  disabled={saving || !paymentDate || !paymentAmount}
                  type="submit"
                >
                  {saving
                    ? editingPaymentId ? "Saving…" : "Recording…"
                    : editingPaymentId ? "Save Changes" : "Record Payment"}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}
    </div>
  );
}
