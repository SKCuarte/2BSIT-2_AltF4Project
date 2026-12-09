"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { getManilaBusinessDate } from "@/lib/product-list";

type SaleOptions = {
  customers: { customer_id: string; customer_name: string }[];
  employees: { employee_id: string; employee_name: string }[];
};

type SaleHeader = {
  trans_no: string;
  sales_date: string | null;
  customer_id: string | null;
  employee_id: string | null;
  status: "Active" | "Inactive";
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

function isSaleHeaderResponse(value: unknown): value is { sale: SaleHeader } {
  return isRecord(value) &&
    isRecord(value.sale) &&
    typeof value.sale.trans_no === "string" &&
    (typeof value.sale.sales_date === "string" || value.sale.sales_date === null) &&
    (typeof value.sale.customer_id === "string" || value.sale.customer_id === null) &&
    (typeof value.sale.employee_id === "string" || value.sale.employee_id === null) &&
    (value.sale.status === "Active" || value.sale.status === "Inactive");
}

function errorFrom(value: unknown, fallback: string) {
  return isRecord(value) && typeof value.error === "string"
    ? value.error
    : fallback;
}

export function SalesHeaderForm({
  mode,
  transno,
}: {
  mode: "new" | "edit";
  transno?: string;
}) {
  const router = useRouter();
  const [options, setOptions] = useState<SaleOptions | null>(null);
  const [salesDate, setSalesDate] = useState(
    mode === "new" ? getManilaBusinessDate() : ""
  );
  const [customerId, setCustomerId] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [recordReady, setRecordReady] = useState(mode === "new");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadFormData() {
      setLoading(true);
      setErrorMessage("");
      setRecordReady(mode === "new");

      try {
        const [optionsResponse, saleResponse] = await Promise.all([
          fetch("/api/sales/options", {
            signal: controller.signal,
            cache: "no-store",
          }),
          mode === "edit" && transno
            ? fetch(`/api/sales/${encodeURIComponent(transno)}`, {
                signal: controller.signal,
                cache: "no-store",
              })
            : Promise.resolve(null),
        ]);
        const optionsResult: unknown = await optionsResponse.json();
        const saleResult: unknown = saleResponse
          ? await saleResponse.json()
          : null;

        if (cancelled) return;
        if (!optionsResponse.ok) {
          setErrorMessage(errorFrom(
            optionsResult,
            "Unable to load customers and employees. Please try again."
          ));
          return;
        }
        if (!isSaleOptionsResponse(optionsResult)) {
          setErrorMessage("The sale options response was invalid. Please try again.");
          return;
        }
        setOptions(optionsResult);

        if (mode === "edit") {
          if (!saleResponse?.ok || !isSaleHeaderResponse(saleResult)) {
            setErrorMessage(errorFrom(
              saleResult,
              "Unable to load this sale. Please return to the Sales List and try again."
            ));
            return;
          }
          if (saleResult.sale.status !== "Active") {
            setErrorMessage("Inactive Sales transactions cannot be edited.");
            return;
          }
          setSalesDate(saleResult.sale.sales_date ?? "");
          setCustomerId(saleResult.sale.customer_id ?? "");
          setEmployeeId(saleResult.sale.employee_id ?? "");
          setRecordReady(true);
        }
      } catch {
        if (!cancelled) {
          setErrorMessage(
            "Unable to load the Sales form. Please check your connection and try again."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadFormData();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [mode, transno]);

  async function saveSale(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");

    if (!salesDate || !customerId || !employeeId || !options || !recordReady) {
      setErrorMessage("Complete the Sales Date, Customer, and Employee fields.");
      return;
    }

    setSaving(true);
    try {
      const response = await fetch(
        mode === "edit" && transno
          ? `/api/sales/${encodeURIComponent(transno)}`
          : "/api/sales",
        {
          method: mode === "edit" ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sales_date: salesDate,
            customer_id: customerId,
            employee_id: employeeId,
          }),
        }
      );
      const result: unknown = await response.json();

      if (!response.ok) {
        setErrorMessage(errorFrom(result, "Unable to save this sale. Please try again."));
        return;
      }

      if (mode === "new") {
        if (
          !isRecord(result) ||
          !isRecord(result.sale) ||
          typeof result.sale.trans_no !== "string" ||
          !/^TR\d{6}$/.test(result.sale.trans_no)
        ) {
          setErrorMessage("The saved sale response was invalid. Please refresh the list.");
          return;
        }
      } else if (!isRecord(result) || result.success !== true) {
        setErrorMessage("The updated sale response was invalid. Please refresh the list.");
        return;
      }

      router.push("/dashboard/sales");
    } catch {
      setErrorMessage("Unable to save this sale. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="sales-header-heading" className="um-customer-form-panel">
      <div className="um-customer-form-heading">
        <div>
          <h2 id="sales-header-heading">
            {mode === "edit" ? `Edit Sale ${transno}` : "New Sale"}
          </h2>
          <p>Enter the sale header information.</p>
        </div>
      </div>

      {loading ? (
        <p role="status">Loading Sales form…</p>
      ) : (
        <form onSubmit={saveSale}>
          <div className="um-customer-form-grid">
            <label className="um-customer-form-field">
              <span>Transaction No.</span>
              <input
                aria-label="Transaction No."
                readOnly
                type="text"
                value={mode === "edit" ? transno ?? "" : "Auto-generated on save"}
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
                disabled={!options}
                onChange={(event) => setCustomerId(event.target.value)}
                required
                value={customerId}
              >
                <option value="">Select a customer</option>
                {options?.customers.map((customer) => (
                  <option key={customer.customer_id} value={customer.customer_id}>
                    {customer.customer_id} — {customer.customer_name}
                  </option>
                ))}
              </select>
            </label>

            <label className="um-customer-form-field">
              <span>Employee (Salesperson)</span>
              <select
                aria-label="Employee (Salesperson)"
                disabled={!options}
                onChange={(event) => setEmployeeId(event.target.value)}
                required
                value={employeeId}
              >
                <option value="">Select a salesperson</option>
                {options?.employees.map((employee) => (
                  <option key={employee.employee_id} value={employee.employee_id}>
                    {employee.employee_id} — {employee.employee_name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {errorMessage && <p className="msg" role="alert">{errorMessage}</p>}

          <div className="um-customer-form-footer">
            <button
              className="um-customer-form-cancel"
              onClick={() => router.push("/dashboard/sales")}
              type="button"
            >
              Cancel
            </button>
            <button
              className="um-customer-form-submit"
              disabled={saving || !options || !recordReady}
              type="submit"
            >
              {saving ? "Saving…" : mode === "edit" ? "Save Changes" : "Save Sale"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
