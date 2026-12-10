import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import { SalesHeaderForm } from "@/components/sales-header-form";
import {
  canAccessModuleData,
  getDashboardSidebarAccess,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export async function SalesHeaderPage({
  mode,
  transno,
}: {
  mode: "new" | "edit";
  transno?: string;
}) {
  await connection();
  const access = await getDashboardAccess();
  if (access.status === "unauthenticated") redirect("/login");
  if (access.status === "password") redirect("/login?error=setup_required");
  if (access.status === "forbidden") redirect("/no-access");
  if (access.status !== "ok") {
    return <main className="registration-page"><section className="registration-card" role="alert">
      <h1>Sales unavailable</h1><p>Unable to verify your access. Please try again later.</p>
    </section></main>;
  }
  if (!canAccessModuleData(access, "SALES", mode === "new" ? "ADD_SALE" : "EDIT_SALE")) {
    redirect("/no-access");
  }

  return (
    <main className="um-page">
      <DashboardSidebar
        access={getDashboardSidebarAccess(access)}
        active="/dashboard/sales"
      />
      <div className="um-main">
        <header className="um-topbar">
          <h1>{mode === "edit" ? "Edit Sale" : "New Sale"}</h1>
          <span className="um-role-badge" data-role={access.role}>{access.role}</span>
        </header>
        <div className="um-content">
          <SalesHeaderForm mode={mode} transno={transno} />
        </div>
      </div>
    </main>
  );
}
