import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { SalesBalances } from "@/components/sales-balances";
import {
  canAccessModuleData,
  getDashboardSidebarAccess,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function SalesBalancesPage() {
  await connection();
  const access = await getDashboardAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (
    access.status === "forbidden" ||
    (access.status === "ok" &&
      !canAccessModuleData(access, "SALES", "VIEW_SALE_DETAIL"))
  ) {
    redirect("/no-access");
  }
  if (access.status !== "ok") {
    return (
      <main className="registration-page">
        <section className="registration-card" role="alert">
          <h1>Sales balances unavailable</h1>
          <p>Unable to verify your access. Please try again later.</p>
        </section>
      </main>
    );
  }

  return (
    <main className="um-page">
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active="/dashboard/sales"
      />
      <div className="um-main">
        <header className="um-topbar">
          <h1>Sales Balances</h1>
          <span className="um-role-badge" data-role={access.role}>
            {access.role}
          </span>
        </header>
        <div className="um-content">
          <SalesBalances />
        </div>
      </div>
    </main>
  );
}
