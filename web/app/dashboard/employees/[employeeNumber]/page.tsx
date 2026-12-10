import { redirect } from "next/navigation";
import { connection } from "next/server";
import { EmployeeProfile } from "@/components/employee-profile";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import {
  getDashboardSidebarAccess,
  hasJobHistoryRight,
  hasModuleAccess,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export default async function EmployeeProfilePage({
  params,
}: {
  params: Promise<{ employeeNumber: string }>;
}) {
  await connection();
  const { employeeNumber } = await params;
  const access = await getDashboardAccess();

  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (
    access.status === "forbidden" ||
    (access.status === "ok" && !hasModuleAccess(access, "HR"))
  ) {
    redirect("/no-access");
  }
  if (access.status !== "ok") {
    return (
      <main className="registration-page">
        <section className="registration-card" role="alert">
          <h1>Employee profile unavailable</h1>
          <p>Unable to verify your access. Please try again later.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="um-page">
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active="/dashboard/employees"
      />
      <div className="um-main">
        <header className="um-topbar">
          <h1>Employee Profile</h1>
          <span className="um-role-badge" data-role={access.role}>
            {access.role}
          </span>
        </header>
        <div className="um-content">
          <EmployeeProfile
            employeeNumber={employeeNumber}
            role={access.role}
            canViewJobHistory={hasJobHistoryRight(
              access,
              "VIEW_JOB_HISTORY"
            )}
          />
        </div>
      </div>
    </main>
  );
}
