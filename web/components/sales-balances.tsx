"use client";

import { useEffect, useState } from "react";
import { formatProductPrice } from "@/lib/product-list";

type TransactionBalance = {
  trans_no: string;
  sales_date: string | null;
  customer_id: string | null;
  status: "Active" | "Inactive";
  is_deleted: boolean;
  sale_total: string | null;
  total_active_payments: string | null;
  outstanding_balance: string | null;
  unresolved_price_line_count: number;
  active_payment_count: number;
  inactive_payment_count: number;
  unresolved_active_payment_count: number;
};

type CustomerBalance = {
  customer_id: string;
  customer_name: string | null;
  status: "Active" | "Inactive";
  is_deleted: boolean;
  active_sale_count: number;
  outstanding_balance: string | null;
  unresolved_sale_count: number;
};

type BalanceResponse = {
  transactions: TransactionBalance[];
  customers: CustomerBalance[];
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isMoney(value: unknown) {
  return value === null ||
    (typeof value === "string" && /^-?\d+(?:\.\d{1,2})?$/.test(value));
}

function isBalanceResponse(value: unknown): value is BalanceResponse {
  return isRecord(value) &&
    Array.isArray(value.transactions) &&
    value.transactions.every((row) =>
      isRecord(row) &&
      typeof row.trans_no === "string" &&
      (typeof row.sales_date === "string" || row.sales_date === null) &&
      (typeof row.customer_id === "string" || row.customer_id === null) &&
      (row.status === "Active" || row.status === "Inactive") &&
      typeof row.is_deleted === "boolean" &&
      isMoney(row.sale_total) &&
      isMoney(row.total_active_payments) &&
      isMoney(row.outstanding_balance) &&
      isCount(row.unresolved_price_line_count) &&
      isCount(row.active_payment_count) &&
      isCount(row.inactive_payment_count) &&
      isCount(row.unresolved_active_payment_count)
    ) &&
    Array.isArray(value.customers) &&
    value.customers.every((row) =>
      isRecord(row) &&
      typeof row.customer_id === "string" &&
      (typeof row.customer_name === "string" || row.customer_name === null) &&
      (row.status === "Active" || row.status === "Inactive") &&
      typeof row.is_deleted === "boolean" &&
      isCount(row.active_sale_count) &&
      isMoney(row.outstanding_balance) &&
      isCount(row.unresolved_sale_count)
    );
}

function responseError(value: unknown) {
  return isRecord(value) && typeof value.error === "string"
    ? value.error
    : "Unable to load sales balances. Please try again.";
}

function transactionWarning(transaction: TransactionBalance) {
  if (transaction.unresolved_price_line_count > 0) {
    return "Missing historical price";
  }
  if (transaction.unresolved_active_payment_count > 0) {
    return "Unresolved payment amount";
  }
  return "Balance unavailable";
}

export function SalesBalances() {
  const [balances, setBalances] = useState<BalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadBalances() {
      setLoading(true);
      setErrorMessage("");
      try {
        const response = await fetch("/api/sales/balances", {
          signal: controller.signal,
          cache: "no-store",
        });
        const result: unknown = await response.json();
        if (cancelled) return;
        if (!response.ok) {
          setBalances(null);
          setErrorMessage(responseError(result));
          return;
        }
        if (!isBalanceResponse(result)) {
          setBalances(null);
          setErrorMessage("Sales balances returned an invalid response.");
          return;
        }
        setBalances(result);
      } catch {
        if (!cancelled) {
          setBalances(null);
          setErrorMessage(
            "Unable to load sales balances. Check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadBalances();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  return (
    <section aria-labelledby="sales-balances-heading">
      <header className="um-directory-heading">
        <h2 id="sales-balances-heading">Transaction and Customer Balances</h2>
      </header>
      {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}

      <section aria-labelledby="transaction-balances-heading">
        <h3 id="transaction-balances-heading">Balances per Transaction</h3>
        <div className="um-table-wrap">
          <table aria-label="Balances per transaction" className="um-table">
            <thead>
              <tr>
                <th scope="col">Transaction</th>
                <th scope="col">Date</th>
                <th scope="col">Customer</th>
                <th scope="col">Status</th>
                <th scope="col">Sale Total</th>
                <th scope="col">Active Payments</th>
                <th scope="col">Balance</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="um-state" colSpan={7}>Loading balances...</td></tr>
              ) : !balances || balances.transactions.length === 0 ? (
                <tr><td className="um-state" colSpan={7}>No transaction balances found.</td></tr>
              ) : balances.transactions.map((transaction) => (
                <tr key={transaction.trans_no}>
                  <td>{transaction.trans_no}</td>
                  <td>{transaction.sales_date ?? "—"}</td>
                  <td>{transaction.customer_id ?? "No customer"}</td>
                  <td>{transaction.status}</td>
                  <td>{formatProductPrice(transaction.sale_total)}</td>
                  <td>{formatProductPrice(transaction.total_active_payments)}</td>
                  <td>
                    {transaction.outstanding_balance === null ? (
                      <span>
                        Unavailable
                        <small className="transaction-balance-note">
                          {transactionWarning(transaction)}
                        </small>
                      </span>
                    ) : formatProductPrice(transaction.outstanding_balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="customer-balances-heading">
        <h3 id="customer-balances-heading">Balances per Customer</h3>
        <div className="um-table-wrap">
          <table aria-label="Balances per customer" className="um-table">
            <thead>
              <tr>
                <th scope="col">Customer</th>
                <th scope="col">Name</th>
                <th scope="col">Status</th>
                <th scope="col">Active Sales</th>
                <th scope="col">Outstanding Balance</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td className="um-state" colSpan={5}>Loading balances...</td></tr>
              ) : !balances || balances.customers.length === 0 ? (
                <tr><td className="um-state" colSpan={5}>No customer balances found.</td></tr>
              ) : balances.customers.map((customer) => (
                <tr key={customer.customer_id}>
                  <td>{customer.customer_id}</td>
                  <td>{customer.customer_name ?? "—"}</td>
                  <td>{customer.status}</td>
                  <td>{customer.active_sale_count}</td>
                  <td>
                    {customer.outstanding_balance === null ? (
                      <span>
                        Unavailable
                        <small className="transaction-balance-note">
                          {customer.unresolved_sale_count} unresolved sale(s)
                        </small>
                      </span>
                    ) : formatProductPrice(customer.outstanding_balance)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </section>
  );
}
