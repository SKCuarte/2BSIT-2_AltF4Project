import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { ModuleOverview } from "@/components/module-overview";
import { getAccessibleReports } from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function ReportsPage() {
  await connection();
  const access = await getDashboardAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (access.status === "forbidden") redirect("/no-access");
  if (access.status !== "ok") {
    return (
      <main className="registration-page">
        <section className="registration-card" role="alert">
          <h1>Reports unavailable</h1>
          <p>Unable to verify your access. Please try again later.</p>
        </section>
      </main>
    );
  }

  const reports = getAccessibleReports(access);
  if (reports.length === 0) redirect("/no-access");

  return (
    <main className="um-page">
      <DashboardSidebar access={access} active="/dashboard/reports" />
      <div className="um-main">
        <header className="um-topbar">
          <h1>Reports</h1>
          <span className="um-role-badge" data-role={access.role}>
            {access.role}
          </span>
        </header>
        <div className="um-content">
          <ModuleOverview
            title="Reports"
            titleId="reports-title"
            items={reports.map((report) => ({
              href: `/dashboard/reports/${report.slug}`,
              label: report.name,
            }))}
          />
        </div>
      </div>
    </main>
  );
}
