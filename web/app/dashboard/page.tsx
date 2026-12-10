import Link from "next/link";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import {
  getDashboardSidebarAccess,
  getAccessibleReports,
  getAccessibleHRSubmodules,
  hasModuleAccess,
  MODULES,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

const MODULE_ICONS: Record<string, string> = {
  CUSTOMER: "👥",
  PRODUCT: "📦",
  HR: "👔",
  SALES: "📈",
  REPORTS: "📊",
};

export const instant = false;

export default async function DashboardPage() {
  await connection();
  const access = await getDashboardAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (access.status === "forbidden") redirect("/no-access");
  if (access.status !== "ok") {
    return <main className="registration-page"><section className="registration-card" role="alert">
      <h1>Dashboard unavailable</h1><p>Unable to verify your access. Please try again later.</p>
    </section></main>;
  }

  const accessibleHRSubmodules = getAccessibleHRSubmodules(access);
  const dashboardModules = MODULES.filter((module) => {
    if (module.code === "DEPARTMENT") return false;
    if (module.code === "HR") return accessibleHRSubmodules.length > 0;
    if (module.code === "REPORTS") return getAccessibleReports(access).length > 0;
    return hasModuleAccess(access, module.code);
  });

  return (
    <main className="um-page">
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active="/dashboard"
      />
      <div className="um-main">
        <header className="um-topbar"><h1>Dashboard</h1><span className="um-role-badge">{access.role}</span></header>
        <div className="um-content um-dashboard-content">
          <section aria-labelledby="dashboard-welcome" className="um-welcome">
            <p className="um-eyebrow">HOPE, INC. ERP</p>
            <h2 id="dashboard-welcome">Welcome to Dashboard</h2>
            <p>Welcome to your Hope, Inc. ERP workspace.</p>
          </section>
          <section aria-labelledby="quick-actions" className="dashboard-quick-actions">
            <h2 id="quick-actions">Quick Actions</h2>
            <div className="dashboard-tiles">
              {dashboardModules.map((module) => (
                <Link
                  className="dashboard-tile"
                  key={module.code}
                  href={`/dashboard/${module.slug}`}
                >
                  <span aria-hidden="true" className="dashboard-tile-icon">
                    {MODULE_ICONS[module.code]}
                  </span>
                  <span className="dashboard-tile-copy">
                    <strong>{module.name}</strong>
                  </span>
                </Link>
              ))}
              {(access.role === "Admin" || access.role === "Superadmin") && (
                <Link className="dashboard-tile" href="/dashboard/users">
                  <span aria-hidden="true" className="dashboard-tile-icon">🔐</span>
                  <span className="dashboard-tile-copy">
                    <strong>User Management</strong>
                  </span>
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
