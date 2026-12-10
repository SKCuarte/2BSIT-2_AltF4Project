import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { ReportViewer } from "@/components/report-viewer";
import {
  canAccessReport,
  getDashboardSidebarAccess,
  REPORTS,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function ReportPage({
  params,
}: {
  params: Promise<{ report: string }>;
}) {
  await connection();
  const { report: slug } = await params;
  const report = REPORTS.find((item) => item.slug === slug);
  if (!report) notFound();

  const access = await getDashboardAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (
    access.status === "forbidden" ||
    (access.status === "ok" && !canAccessReport(access, slug))
  ) {
    redirect("/no-access");
  }
  if (access.status !== "ok") {
    return (
      <main className="registration-page">
        <section className="registration-card" role="alert">
          <h1>Report unavailable</h1>
          <p>Unable to verify your access. Please try again later.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="um-page">
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active={`/dashboard/reports/${report.slug}`}
      />
      <div className="um-main">
        <header className="um-topbar">
          <h1>{report.name}</h1>
          <span className="um-role-badge" data-role={access.role}>
            {access.role}
          </span>
        </header>
        <div className="um-content">
          <ReportViewer key={report.slug} report={report.slug} />
        </div>
      </div>
    </main>
  );
}
