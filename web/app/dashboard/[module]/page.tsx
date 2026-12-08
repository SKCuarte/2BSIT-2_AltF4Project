import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { CustomerList } from "@/components/customer-list";
import { ProductList } from "@/components/product-list";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { getEffectiveModuleRights, MODULES } from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  await connection();
  const { module: slug } = await params;
  const entry = MODULES.find((item) => item.slug === slug);
  if (!entry && slug !== "system-settings") notFound();
  const access = await getDashboardAccess();
  const permissions = access.status === "ok" && entry
    ? getEffectiveModuleRights(access, entry.code)
    : [];
  const canAddCustomer = permissions.some(
    (permission: { action: string }) => permission.action === "ADD"
  );
  const canEditCustomer = permissions.some(
    (permission: { action: string }) => permission.action === "EDIT"
  );
  const canDeleteCustomer = permissions.some(
    (permission: { action: string }) => permission.action === "DELETE"
  );
  const canRestoreCustomer = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  const canAddProduct = permissions.some(
    (permission: { action: string }) => permission.action === "ADD"
  );
  const canEditProduct = permissions.some(
    (permission: { action: string }) => permission.action === "EDIT"
  );
  const canDeleteProduct = permissions.some(
    (permission: { action: string }) => permission.action === "DELETE"
  );
  const canAddPrice = permissions.some(
    (permission: { action: string }) => permission.action === "ADD_PRICE"
  );
  const canEditPrice = permissions.some(
    (permission: { action: string }) => permission.action === "EDIT_PRICE"
  );
  const canDeletePrice = permissions.some(
    (permission: { action: string }) => permission.action === "DELETE_PRICE"
  );
  const canRestoreProduct = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  const canRestorePrice = canRestoreProduct;
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (access.status === "forbidden" || (access.status === "ok" &&
      (entry ? permissions.length === 0 : access.role !== "Superadmin"))) redirect("/no-access");
  if (access.status !== "ok") {
    return <main className="registration-page"><section className="registration-card" role="alert">
      <h1>Module unavailable</h1><p>Unable to verify your access. Please try again later.</p>
    </section></main>;
  }
  const title = entry?.code === "CUSTOMER"
    ? "Customer"
    : entry?.name ?? "System Settings";
  return <main className="um-page">
    <DashboardSidebar access={access} active={`/dashboard/${slug}`} />
    <div className="um-main">
      <header className="um-topbar"><h1>{title}</h1><span className="um-role-badge" data-role={access.role}>{access.role}</span></header>
      <div className="um-content">
        {entry ? (
          entry.code === "CUSTOMER" ? (
            <CustomerList
              canAddCustomer={canAddCustomer}
              canEditCustomer={canEditCustomer}
              canDeleteCustomer={canDeleteCustomer}
              canRestoreCustomer={canRestoreCustomer}
              role={access.role}
            />
          ) : entry.code === "PRODUCT" ? (
            <ProductList
              role={access.role}
              canAddProduct={canAddProduct}
              canEditProduct={canEditProduct}
              canDeleteProduct={canDeleteProduct}
              canRestoreProduct={canRestoreProduct}
              canAddPrice={canAddPrice}
              canEditPrice={canEditPrice}
              canDeletePrice={canDeletePrice}
              canRestorePrice={canRestorePrice}
            />
          ) : (
            <div className="dashboard-module-placeholder">
              <p>{entry.description}</p>
              <section aria-labelledby="assigned-module-rights">
                <h2 id="assigned-module-rights">
                  {access.role === "Admin" || access.role === "Superadmin"
                    ? "Your effective permissions"
                    : "Your assigned permissions"}
                </h2>
                <ul>
                  {permissions.map((permission: { id: string; label: string }) => (
                    <li key={permission.id}>{permission.label}</li>
                  ))}
                </ul>
              </section>
              <p>
                These are permission assignments, not available actions. Module
                operations and reports are not implemented yet.
              </p>
              <Link className="dashboard-return-link" href="/dashboard">
                Return to Dashboard
              </Link>
            </div>
          )
        ) : (
          <p>This module is not yet available.</p>
        )}
      </div>
    </div>
  </main>;
}
