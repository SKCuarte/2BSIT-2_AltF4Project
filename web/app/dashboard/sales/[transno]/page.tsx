import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { TransactionDetails } from "@/components/transaction-details";
import { DashboardSidebar } from "@/components/dashboard-sidebar";
import {
  canAccessModuleData,
  getDashboardSidebarAccess,
} from "@/lib/dashboard-policy.mjs";
import { getDashboardAccess } from "@/lib/require-right";

export const instant = false;

export default async function TransactionDetailsPage({
  params,
}: {
  params: Promise<{ transno: string }>;
}) {
  await connection();
  const { transno } = await params;
  if (!/^TR\d{6}$/.test(transno)) notFound();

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
          <h1>Transaction unavailable</h1>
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
          <h1>Transaction Details</h1>
          <span className="um-role-badge" data-role={access.role}>
            {access.role}
          </span>
        </header>
        <div className="um-content">
          <TransactionDetails
            role={access.role}
            transno={transno}
          />
        </div>
      </div>
    </main>
  );
}
