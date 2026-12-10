import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { CustomerList } from "@/components/customer-list";
import { DepartmentList } from "@/components/department-list";
import { EmployeeList } from "@/components/employee-list";
import { JobList } from "@/components/job-list";
import {
  HRSubmoduleRedirect,
  HRSubmoduleVisitTracker,
} from "@/components/hr-submodule-navigation";
import { ProductList } from "@/components/product-list";
import { SalesList } from "@/components/sales-list";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import {
  canAccessModuleData,
  getDashboardSidebarAccess,
  getAccessibleHRSubmodules,
  getHRSubmodule,
  getEffectiveModuleRights,
  hasEmployeeRight,
  hasJobHistoryRight,
  hasJobRight,
  hasModuleAccess,
  MODULES,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function ModulePage({ params }: { params: Promise<{ module: string }> }) {
  await connection();
  const { module: slug } = await params;
  if (slug === "job-history") redirect("/dashboard/employees");
  const entry = MODULES.find((item) => item.slug === slug);
  const hrSubmodule = getHRSubmodule(slug);
  const isHRParent = slug === "human-resources";
  if (!entry && !hrSubmodule && !isHRParent && slug !== "system-settings") notFound();
  const access = await getDashboardAccess(isHRParent || Boolean(hrSubmodule));
  const permissionModule = hrSubmodule?.module ?? entry?.code;
  const permissions = access.status === "ok" && permissionModule
    ? getEffectiveModuleRights(access, permissionModule)
    : [];
  const accessibleHRSubmodules = access.status === "ok"
    ? getAccessibleHRSubmodules(access)
    : [];
  const requiredModule = hrSubmodule?.module ?? entry?.code;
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
  const canAddDepartment = permissions.some(
    (permission: { action: string }) => permission.action === "ADD_DEPARTMENT"
  );
  const canEditDepartment = permissions.some(
    (permission: { action: string }) => permission.action === "EDIT_DEPARTMENT"
  );
  const canDeleteDepartment = permissions.some(
    (permission: { action: string }) => permission.action === "DELETE_DEPARTMENT"
  );
  const canAddSale = permissions.some(
    (permission: { action: string }) => permission.action === "ADD_SALE"
  ) && canAccessModuleData(access, "SALES", "ADD_SALE");
  const canEditSale = permissions.some(
    (permission: { action: string }) => permission.action === "EDIT_SALE"
  ) && canAccessModuleData(access, "SALES", "EDIT_SALE");
  const canDeleteSale = permissions.some(
    (permission: { action: string }) => permission.action === "DELETE_SALE"
  ) && canAccessModuleData(access, "SALES", "DELETE_SALE");
  const canViewSaleDetail = permissions.some(
    (permission: { action: string }) => permission.action === "VIEW_SALE_DETAIL"
  ) && canAccessModuleData(access, "SALES", "VIEW_SALE_DETAIL");
  const canAddSaleDetail = permissions.some(
    (permission: { action: string }) => permission.action === "ADD_SALE_DETAIL"
  ) && canAccessModuleData(access, "SALES", "ADD_SALE_DETAIL");
  const canEditSaleDetail = permissions.some(
    (permission: { action: string }) => permission.action === "EDIT_SALE_DETAIL"
  ) && canAccessModuleData(access, "SALES", "EDIT_SALE_DETAIL");
  const canDeleteSaleDetail = permissions.some(
    (permission: { action: string }) => permission.action === "DELETE_SALE_DETAIL"
  ) && canAccessModuleData(access, "SALES", "DELETE_SALE_DETAIL");
  const canRestoreSale = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  const canRestoreSaleDetail = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  const canRestoreDepartment = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  const canAddJob = access.status === "ok" &&
    hasJobRight(access, "ADD_JOB");
  const canEditJob = access.status === "ok" &&
    hasJobRight(access, "EDIT_JOB");
  const canAddEmployee = access.status === "ok" &&
    hasEmployeeRight(access, "ADD_EMPLOYEE");
  const canEditEmployee = access.status === "ok" &&
    hasEmployeeRight(access, "EDIT_EMPLOYEE");
  const canDeleteEmployee = access.status === "ok" &&
    hasEmployeeRight(access, "DELETE_EMPLOYEE");
  const canRestoreEmployee = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  const canDeleteJob = access.status === "ok" &&
    hasJobRight(access, "DELETE_JOB");
  const canRestoreJob = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  const canViewJobHistory = access.status === "ok" &&
    hasJobHistoryRight(access, "VIEW_JOB_HISTORY");
  const canAddJobHistory = access.status === "ok" &&
    hasJobHistoryRight(access, "ADD_JOB_HISTORY");
  const canEditJobHistory = access.status === "ok" &&
    hasJobHistoryRight(access, "EDIT_JOB_HISTORY");
  const canDeleteJobHistory = access.status === "ok" &&
    hasJobHistoryRight(access, "DELETE_JOB_HISTORY");
  const canRestoreJobHistory = access.status === "ok" &&
    (access.role === "Admin" || access.role === "Superadmin");
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (access.status === "forbidden" || (access.status === "ok" &&
      (isHRParent
        ? accessibleHRSubmodules.length === 0
        : requiredModule
          ? !hasModuleAccess(access, requiredModule)
          : access.role !== "Superadmin"))) redirect("/no-access");
  if (access.status !== "ok") {
    return <main className="registration-page"><section className="registration-card" role="alert">
      <h1>Module unavailable</h1><p>Unable to verify your access. Please try again later.</p>
    </section></main>;
  }
  const title = hrSubmodule?.name ?? (entry?.code === "CUSTOMER"
    ? "Customer"
    : entry?.name ?? "System Settings");
  return <main className="um-page">
    <DashboardSidebar
      access={getDashboardSidebarAccess(access)}
      active={`/dashboard/${slug}`}
    />
    <div className="um-main">
      <header className="um-topbar"><h1>{title}</h1><span className="um-role-badge" data-role={access.role}>{access.role}</span></header>
      <div className="um-content">
        {isHRParent ? (
          <HRSubmoduleRedirect
            authUserId={access.authUserId ?? ""}
            accessibleSubmodules={accessibleHRSubmodules.map((submodule) => submodule.slug)}
          />
        ) : hrSubmodule?.slug === "employees" ? (
          <>
            <HRSubmoduleVisitTracker
              authUserId={access.authUserId ?? ""}
              slug="employees"
            />
            <EmployeeList
              role={access.role}
              canAddEmployee={canAddEmployee}
              canEditEmployee={canEditEmployee}
              canDeleteEmployee={canDeleteEmployee}
              canRestoreEmployee={canRestoreEmployee}
              canViewJobHistory={canViewJobHistory}
              canAddJobHistory={canAddJobHistory}
              canEditJobHistory={canEditJobHistory}
              canDeleteJobHistory={canDeleteJobHistory}
              canRestoreJobHistory={canRestoreJobHistory}
            />
          </>
        ) : hrSubmodule?.slug === "jobs" ? (
          <>
            <HRSubmoduleVisitTracker
              authUserId={access.authUserId ?? ""}
              slug="jobs"
            />
            <JobList
              role={access.role}
              canAddJob={canAddJob}
              canEditJob={canEditJob}
              canDeleteJob={canDeleteJob}
              canRestoreJob={canRestoreJob}
            />
          </>
        ) : hrSubmodule?.module === "HR" ? (
          <div className="dashboard-module-placeholder">
            <HRSubmoduleVisitTracker
              authUserId={access.authUserId ?? ""}
              slug={hrSubmodule.slug}
            />
            <p>{hrSubmodule.name} functionality is not implemented yet.</p>
          </div>
        ) : entry ? (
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
          ) : entry.code === "DEPARTMENT" ? (
            <>
              <DepartmentList
                role={access.role}
                canAddDepartment={canAddDepartment}
                canEditDepartment={canEditDepartment}
                canDeleteDepartment={canDeleteDepartment}
                canRestoreDepartment={canRestoreDepartment}
              />
            </>
          ) : entry.code === "SALES" ? (
            <SalesList
              role={access.role}
              canAddSale={canAddSale}
              canEditSale={canEditSale}
              canDeleteSale={canDeleteSale}
              canViewSaleDetail={canViewSaleDetail}
              canAddSaleDetail={canAddSaleDetail}
              canEditSaleDetail={canEditSaleDetail}
              canDeleteSaleDetail={canDeleteSaleDetail}
              canRestoreSale={canRestoreSale}
              canRestoreSaleDetail={canRestoreSaleDetail}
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
