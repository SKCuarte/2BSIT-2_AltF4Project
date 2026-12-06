"use client";

import { useEffect, useState } from "react";
import {
  filterProducts,
  formatProductPrice,
  getProductColumns,
  getProductStatusCounts,
  type ProductListItem,
  type ProductRole,
  type ProductStatusFilter,
} from "@/lib/product-list";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isProductListResponse(
  value: unknown,
  includeAdministrativeFields: boolean
): value is { products: ProductListItem[] } {
  return isRecord(value) &&
    Array.isArray(value.products) &&
    value.products.every((product) =>
      isRecord(product) &&
      typeof product.product_id === "string" &&
      (typeof product.product_name === "string" || product.product_name === null) &&
      (typeof product.unit === "string" || product.unit === null) &&
      (typeof product.unit_price === "string" || product.unit_price === null) &&
      (includeAdministrativeFields
        ? (product.status === "Active" || product.status === "Inactive") &&
          typeof product.stamp === "string"
        : !("status" in product) && !("stamp" in product))
    );
}

function isErrorResponse(value: unknown): value is { error: string } {
  return isRecord(value) && typeof value.error === "string";
}

export function ProductList({ role }: { role: ProductRole }) {
  const canViewAdministrativeFields = role === "Admin" || role === "Superadmin";
  const columns = getProductColumns(role);
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [status, setStatus] = useState<ProductStatusFilter>("active");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function loadProducts() {
      setLoading(true);
      setErrorMessage("");

      try {
        const response = await fetch(
          `/api/products?status=${canViewAdministrativeFields ? "all" : "active"}`,
          { signal: controller.signal, cache: "no-store" }
        );
        const result: unknown = await response.json();
        if (cancelled) return;

        if (!response.ok) {
          setProducts([]);
          setErrorMessage(
            response.status === 401
              ? "Sign in to view products."
              : response.status === 403
                ? "You do not have access to these product records."
                : isErrorResponse(result)
                  ? result.error
                  : "Unable to load products. Please try again."
          );
          return;
        }

        if (!isProductListResponse(result, canViewAdministrativeFields)) {
          setProducts([]);
          setErrorMessage("The product list response was invalid. Please try again.");
          return;
        }

        setProducts(result.products);
      } catch {
        if (!cancelled) {
          setProducts([]);
          setErrorMessage("Unable to load products. Please check your connection and try again.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadProducts();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [canViewAdministrativeFields]);

  const visibleProducts = filterProducts(products, status, search);
  const counts = getProductStatusCounts(products);
  const countLabel = loading || errorMessage ? "—" : undefined;
  const trimmedSearch = search.trim();
  const hasActiveFilters = trimmedSearch.length > 0 || status !== "active";
  const emptyHeading = hasActiveFilters
    ? "No products match your filters."
    : "No active products found.";
  const emptyDescription = hasActiveFilters
    ? "Try a different product code, description, or unit, or clear the filters."
    : "Active product records will appear here.";
  const resultSummary = trimmedSearch
    ? `Showing ${visibleProducts.length} result${visibleProducts.length === 1 ? "" : "s"} for "${trimmedSearch}".`
    : `Showing ${visibleProducts.length} ${status === "all" ? "" : `${status} `}product${visibleProducts.length === 1 ? "" : "s"}.`;

  function clearFilters() {
    setSearch("");
    setStatus("active");
  }

  return (
    <section aria-labelledby="product-list-heading" className="product-list">
      <div className="um-directory-heading">
        <h2 id="product-list-heading">Product Management</h2>
        <div className="um-customer-filter-actions">
          {canViewAdministrativeFields && (
            <div aria-label="Filter products by status" className="um-customer-tabs" role="group">
              {(["active", "inactive", "all"] as const).map((filter) => (
                <button
                  aria-pressed={status === filter}
                  className={`um-customer-tab${status === filter ? " um-customer-tab-active" : ""}`}
                  key={filter}
                  onClick={() => setStatus(filter)}
                  type="button"
                >
                  {filter === "all" ? "All" : filter[0].toUpperCase() + filter.slice(1)} (
                  {countLabel ?? counts[filter]})
                </button>
              ))}
            </div>
          )}
          <label className="um-customer-search">
            <span className="sr-only">
              Search products by product code, description, or unit
            </span>
            <input
              aria-label="Search products by product code, description, or unit"
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search products..."
              type="search"
              value={search}
            />
          </label>
          <button className="um-customer-add" disabled type="button">
            <span aria-hidden="true" className="um-customer-add-icon">+</span>
            Add Product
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
        <div className="um-customer-empty" role="status">Loading products…</div>
      ) : errorMessage ? (
        <div className="um-customer-empty" role="status">Product list unavailable.</div>
      ) : visibleProducts.length === 0 ? (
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
                  {columns.map((column) => (
                    <th key={column.key} scope="col">{column.label}</th>
                  ))}
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visibleProducts.map((product) => (
                  <tr key={product.product_id}>
                    {columns.map((column) => (
                      <td key={column.key}>
                        {column.key === "status" ? (
                          <span className={`um-status um-status-${product.status?.toLowerCase()}`}>
                            <span aria-hidden="true" className="um-status-dot" />
                            {product.status}
                          </span>
                        ) : column.key === "unit_price" ? (
                          formatProductPrice(product.unit_price)
                        ) : (
                          product[column.key] || "—"
                        )}
                      </td>
                    ))}
                    <td>
                      <div aria-label={`Actions for ${product.product_name ?? product.product_id}`} className="um-actions">
                        <button className="um-action" disabled type="button">Prices</button>
                        <button className="um-action um-action-edit" disabled type="button">Edit</button>
                        <button className="um-action um-action-block" disabled type="button">Delete</button>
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
    </section>
  );
}
