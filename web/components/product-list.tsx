"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  filterProducts,
  formatProductPrice,
  getProductColumns,
  getProductStatusCounts,
  PRODUCT_UNITS,
  type ProductListItem,
  type ProductRole,
  type ProductStatusFilter,
} from "@/lib/product-list";
import { PriceHistory } from "@/components/price-history";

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

function isProductTransitionResponse(
  value: unknown
): value is { product_id: string } {
  return isRecord(value) && typeof value.product_id === "string";
}

type ProductForm = {
  mode: "create" | "edit";
  product_code: string;
  description: string;
  unit: string;
};

type ProductFieldErrors = Partial<
  Record<"product_code" | "description" | "unit", string>
>;

function isFieldErrorResponse(value: unknown): value is {
  fieldErrors: ProductFieldErrors;
} {
  return isRecord(value) &&
    isRecord(value.fieldErrors);
}

function isProductMutationResponse(
  value: unknown,
  includeAdministrativeFields: boolean
): value is { product: Omit<ProductListItem, "unit_price"> } {
  return isRecord(value) &&
    isRecord(value.product) &&
    typeof value.product.product_id === "string" &&
    (typeof value.product.product_name === "string" ||
      value.product.product_name === null) &&
    (typeof value.product.unit === "string" ||
      value.product.unit === null) &&
    (includeAdministrativeFields
      ? (value.product.status === "Active" ||
          value.product.status === "Inactive") &&
        typeof value.product.stamp === "string"
      : !("status" in value.product) &&
        !("stamp" in value.product));
}

export function ProductList({
  role,
  canAddProduct,
  canEditProduct,
  canDeleteProduct,
  canRestoreProduct,
  canAddPrice,
  canEditPrice,
  canDeletePrice,
  canRestorePrice,
}: {
  role: ProductRole;
  canAddProduct: boolean;
  canEditProduct: boolean;
  canDeleteProduct: boolean;
  canRestoreProduct: boolean;
  canAddPrice: boolean;
  canEditPrice: boolean;
  canDeletePrice: boolean;
  canRestorePrice: boolean;
}) {
  const canViewAdministrativeFields = role === "Admin" || role === "Superadmin";
  const columns = getProductColumns(role);
  const [products, setProducts] = useState<ProductListItem[]>([]);
  const [status, setStatus] = useState<ProductStatusFilter>("active");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");
  const [form, setForm] = useState<ProductForm | null>(null);
  const [priceHistoryProductId, setPriceHistoryProductId] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ProductFieldErrors>({});
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  const [transitioningProductId, setTransitioningProductId] = useState<string | null>(null);
  const [refreshVersion, setRefreshVersion] = useState(0);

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
  }, [canViewAdministrativeFields, refreshVersion]);

  const visibleProducts = filterProducts(products, status, search);
  const priceHistoryProduct = priceHistoryProductId
    ? products.find((product) => product.product_id === priceHistoryProductId) ?? null
    : null;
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

  function openCreateForm() {
    setForm({
      mode: "create",
      product_code: "",
      description: "",
      unit: "",
    });
    setFieldErrors({});
    setFormError("");
    setSuccessMessage("");
  }

  function openEditForm(product: ProductListItem) {
    setForm({
      mode: "edit",
      product_code: product.product_id,
      description: product.product_name ?? "",
      unit: product.unit ?? "",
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

  async function transitionProduct(
    product: ProductListItem,
    isDeleted: boolean
  ) {
    const operation = isDeleted ? "delete" : "restore";
    const label = product.product_name ?? product.product_id;
    const confirmation = isDeleted
      ? `Delete ${label}? This will only deactivate the product.`
      : `Restore ${label}?`;
    if (!window.confirm(confirmation)) return;

    setTransitioningProductId(product.product_id);
    setActionError("");
    setSuccessMessage("");
    try {
      const response = await fetch(
        `/api/products/${encodeURIComponent(product.product_id)}`,
        {
          method: isDeleted ? "DELETE" : "PATCH",
          ...(isDeleted
            ? {}
            : {
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ is_deleted: false }),
              }),
        }
      );
      const result: unknown = await response.json();

      if (!response.ok) {
        setActionError(
          isErrorResponse(result)
            ? result.error
            : `Unable to ${operation} this product. Please try again.`
        );
        return;
      }

      if (
        !isProductTransitionResponse(result) ||
        result.product_id !== product.product_id
      ) {
        setActionError("The product change response was invalid. Please refresh the list.");
        return;
      }

      setSuccessMessage(isDeleted ? "Product deleted." : "Product restored.");
      setRefreshVersion((current) => current + 1);
    } catch {
      setActionError(
        `Unable to ${operation} this product. Please check your connection and try again.`
      );
    } finally {
      setTransitioningProductId(null);
    }
  }

  async function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form) return;

    setSaving(true);
    setFieldErrors({});
    setFormError("");
    try {
      const response = await fetch("/api/products", {
        method: form.mode === "create" ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_code: form.product_code,
          description: form.description,
          unit: form.unit,
        }),
      });
      const result: unknown = await response.json();

      if (!response.ok) {
        setFieldErrors(isFieldErrorResponse(result) ? result.fieldErrors : {});
        setFormError(
          isErrorResponse(result)
            ? result.error
            : "Unable to save this product. Please try again."
        );
        return;
      }

      if (!isProductMutationResponse(result, canViewAdministrativeFields)) {
        setFormError("The saved product response was invalid. Please refresh the list.");
        return;
      }

      const savedProduct = {
        ...result.product,
        unit_price: null,
      };
      setProducts((current) => {
        const existing = current.find(
          (product) => product.product_id === savedProduct.product_id
        );
        const remaining = current.filter(
          (product) => product.product_id !== savedProduct.product_id
        );
        return [...remaining, {
          ...savedProduct,
          unit_price: existing?.unit_price ?? null,
        }].sort(
          (left, right) => left.product_id.localeCompare(right.product_id)
        );
      });
      setForm(null);
      setFieldErrors({});
      setFormError("");
      setSuccessMessage(
        form.mode === "create" ? "Product added." : "Changes saved."
      );
      if (form.mode === "create") setStatus("active");
    } catch {
      setFormError("Unable to save this product. Please check your connection and try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section
      aria-labelledby={form ? "product-form-heading" : "product-list-heading"}
      className={`product-list${form ? " customer-list-form-open" : ""}`}
    >
      {form && (
        <>
          <button className="um-customer-back" onClick={closeForm} type="button">
            <span aria-hidden="true">←</span>
            Back to product list
          </button>
          <form
            aria-labelledby="product-form-heading"
            className="um-customer-form-panel"
            onSubmit={saveProduct}
          >
            <div className="um-customer-form-heading">
              <div>
                <h3 id="product-form-heading">
                  {form.mode === "create" ? "Add product" : "Edit product"}
                </h3>
                <p>Fields marked * are required.</p>
              </div>
            </div>
            {formError && (
              <p className="um-customer-form-error" role="alert">{formError}</p>
            )}
            <div className="um-customer-form-grid">
              <label className="um-customer-form-field">
                <span>Product Code <span aria-hidden="true">*</span></span>
                <input
                  aria-describedby={fieldErrors.product_code ? "product-code-hint product-code-error" : "product-code-hint"}
                  aria-invalid={Boolean(fieldErrors.product_code)}
                  autoFocus={form.mode === "create"}
                  maxLength={6}
                  onChange={(event) => {
                    setForm({ ...form, product_code: event.target.value });
                    setFieldErrors((current) => ({ ...current, product_code: undefined }));
                  }}
                  placeholder="e.g. P-006"
                  readOnly={form.mode === "edit"}
                  required
                  value={form.product_code}
                />
                <span className="um-customer-field-hint" id="product-code-hint">
                  {form.mode === "create"
                    ? "Up to 6 characters."
                    : "Product Code cannot be changed."}
                </span>
                {fieldErrors.product_code && (
                  <span className="um-customer-field-error" id="product-code-error">
                    {fieldErrors.product_code}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Description <span aria-hidden="true">*</span></span>
                <input
                  aria-describedby={fieldErrors.description ? "product-description-hint product-description-error" : "product-description-hint"}
                  aria-invalid={Boolean(fieldErrors.description)}
                  maxLength={30}
                  onChange={(event) => {
                    setForm({ ...form, description: event.target.value });
                    setFieldErrors((current) => ({ ...current, description: undefined }));
                  }}
                  placeholder="e.g. Packing Tape"
                  required
                  value={form.description}
                />
                <span className="um-customer-field-hint" id="product-description-hint">
                  Up to 30 characters.
                </span>
                {fieldErrors.description && (
                  <span className="um-customer-field-error" id="product-description-error">
                    {fieldErrors.description}
                  </span>
                )}
              </label>
              <label className="um-customer-form-field">
                <span>Unit <span aria-hidden="true">*</span></span>
                <select
                  aria-describedby={fieldErrors.unit ? "product-unit-hint product-unit-error" : "product-unit-hint"}
                  aria-invalid={Boolean(fieldErrors.unit)}
                  onChange={(event) => {
                    setForm({ ...form, unit: event.target.value });
                    setFieldErrors((current) => ({ ...current, unit: undefined }));
                  }}
                  required
                  value={form.unit}
                >
                  <option value="">Select unit</option>
                  {PRODUCT_UNITS.map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
                <span className="um-customer-field-hint" id="product-unit-hint">
                  Select an allowed database unit.
                </span>
                {fieldErrors.unit && (
                  <span className="um-customer-field-error" id="product-unit-error">
                    {fieldErrors.unit}
                  </span>
                )}
              </label>
            </div>
            <div className="um-customer-form-footer">
              <button className="um-customer-form-submit" disabled={saving} type="submit">
                {saving
                  ? "Saving…"
                  : form.mode === "create"
                    ? "Save product"
                    : "Save changes"}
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
          {canAddProduct && (
            <button className="um-customer-add" onClick={openCreateForm} type="button">
              <span aria-hidden="true" className="um-customer-add-icon">+</span>
              Add Product
            </button>
          )}
        </div>
      </div>

      {successMessage && (
        <p className="um-customer-success" role="status">{successMessage}</p>
      )}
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
                        <button
                          className="um-action"
                          onClick={() => setPriceHistoryProductId(product.product_id)}
                          type="button"
                        >
                          Prices
                        </button>
                        {canEditProduct && (
                          <button
                            className="um-action um-action-edit"
                            onClick={() => openEditForm(product)}
                            type="button"
                          >
                            Edit
                          </button>
                        )}
                        {product.status === "Inactive" ? (
                          canRestoreProduct && (
                            <button
                              className="um-action um-action-restore um-action-no-hover"
                              disabled={transitioningProductId !== null}
                              onClick={() => void transitionProduct(product, false)}
                              type="button"
                            >
                              {transitioningProductId === product.product_id
                                ? "Restoring…"
                                : "Restore"}
                            </button>
                          )
                        ) : (
                          canDeleteProduct && (
                            <button
                              className="um-action um-action-block um-action-no-hover"
                              disabled={transitioningProductId !== null}
                              onClick={() => void transitionProduct(product, true)}
                              type="button"
                            >
                              {transitioningProductId === product.product_id
                                ? "Deleting…"
                                : "Delete"}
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
          <p className="um-customer-result-note">{resultSummary}</p>
        </>
      )}
      {priceHistoryProduct && (
        <PriceHistory
          key={priceHistoryProduct.product_id}
          product={priceHistoryProduct}
          canAddPrice={canAddPrice}
          canEditPrice={canEditPrice}
          canDeletePrice={canDeletePrice}
          canRestorePrice={canRestorePrice}
          onClose={() => setPriceHistoryProductId(null)}
          onChanged={() => setRefreshVersion((current) => current + 1)}
        />
      )}
    </section>
  );
}
