import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import {
  getAccessibleReports,
  getDashboardSidebarAccess,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function ReportsPage() {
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
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active="/dashboard/reports"
      />
      <div className="um-main">
        <header className="um-topbar">
          <h1>Reports</h1>
          <span className="um-role-badge" data-role={access.role}>
            {access.role}
          </span>
        </header>
        <div className="um-content">
          <section className="report-index" aria-labelledby="reports-title">
            <h2 id="reports-title">Reports</h2>
            <div className="report-index-links">
              {reports.map((report) => (
                <Link
                  className="report-index-link"
                  href={`/dashboard/reports/${report.slug}`}
                  key={report.slug}
                >
                  {report.name}
                </Link>
              ))}
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
