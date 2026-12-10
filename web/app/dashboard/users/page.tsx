import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { SuperadminApprovalPanel } from "@/components/superadmin-approval-panel";
import { SuperadminNotificationRetryPanel } from "@/components/superadmin-notification-retry-panel";
import { UserManagement } from "@/components/user-management";
import { getDashboardSidebarAccess } from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function UserManagementPage() {
  await connection();
  const access = await getDashboardAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (access.status === "forbidden") redirect("/no-access");
  if (access.status !== "ok") {
    return <main className="registration-page"><section className="registration-card" role="alert">
      <h1>User Management unavailable</h1><p>Unable to verify administrator access. Try again later.</p>
    </section></main>;
  }
  if (access.role !== "Superadmin" && access.role !== "Admin") redirect("/no-access");
  return (
    <main className="um-page">
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active="/dashboard/users"
      />
      <div className="um-main">
        <header className="um-topbar"><h1>User Management</h1><span className="um-role-badge">{access.role}</span></header>
        <div className="um-content">
          <UserManagement actorRole={access.role}>
            <SuperadminApprovalPanel />
            {access.role === "Superadmin" && <SuperadminNotificationRetryPanel />}
          </UserManagement>
        </div>
      </div>
    </main>
  );
}
