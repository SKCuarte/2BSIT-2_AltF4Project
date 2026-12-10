import { redirect } from "next/navigation";
import { connection } from "next/server";
import { AuditLogViewer } from "@/components/audit-log-viewer";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { getDashboardSidebarAccess } from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function AuditLogPage() {
  await connection();
  const access = await getDashboardAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (access.status === "forbidden") redirect("/no-access");
  if (access.status === "ok" && access.role !== "Superadmin") {
    redirect("/no-access");
  }
  if (access.status !== "ok") {
    return (
      <main className="registration-page">
        <section className="registration-card" role="alert">
          <h1>Audit log unavailable</h1>
          <p>Unable to verify Superadmin access. Please try again later.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="um-page">
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active="/dashboard/audit-log"
      />
      <div className="um-main">
        <header className="um-topbar">
          <h1>Audit Log</h1>
          <span className="um-role-badge" data-role={access.role}>
            {access.role}
          </span>
        </header>
        <div className="um-content">
          <section aria-labelledby="audit-log-title" className="report-paper">
            <div className="report-heading">
              <div>
                <h2 id="audit-log-title">Audit history</h2>
                <p className="report-description">
                  Read-only activity records. Date filters use Kuala Lumpur time.
                </p>
              </div>
            </div>
            <AuditLogViewer />
          </section>
        </div>
      </div>
    </main>
  );
}
