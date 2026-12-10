
import Link from "next/link";
import {
  getAccessibleReports,
  getAccessibleHRSubmodules,
  hasModuleAccess,
  MODULES,
} from "@/lib/dashboard-policy.mjs";
import { LogoutButton } from "@/components/logout-button";

const SIDEBAR_MODULE_ORDER = [
  "CUSTOMER",
  "PRODUCT",
  "HR",
  "SALES",
  "REPORTS",
];

type Access = {
  role: string;
  firstName: string | null;
  lastName: string | null;
  catalogue: { module: string; action: string }[];
  grants: { module: string; action: string }[];
  moduleGrants: string[];
};

export function DashboardSidebar({
  access,
  active,
}: {
  access: Access;
  active: string;
}) {
  const accountName = [
    access.firstName?.trim() ?? "",
    access.lastName?.trim() ?? "",
  ].filter(Boolean).join(" ") || "Hope, Inc. Account";

  const hrSubmodules = getAccessibleHRSubmodules(access);
  const reports = getAccessibleReports(access);
  const canViewDepartments = hasModuleAccess(access, "DEPARTMENT");
  const showHRGroup = hrSubmodules.length > 0 || canViewDepartments;
  const isHRSectionActive = active === "/dashboard/human-resources" ||
    hrSubmodules.some((submodule) => active === `/dashboard/${submodule.slug}`) ||
    (canViewDepartments && active === "/dashboard/departments");
  const isReportsSectionActive = active === "/dashboard/reports" ||
    active.startsWith("/dashboard/reports/");
  const sidebarModules = MODULES.filter((module) =>
    module.code === "HR"
      ? showHRGroup
      : module.code === "REPORTS"
        ? reports.length > 0
      : module.code !== "DEPARTMENT" &&
        hasModuleAccess(access, module.code)
  ).sort(
    (left, right) =>
      SIDEBAR_MODULE_ORDER.indexOf(left.code) -
      SIDEBAR_MODULE_ORDER.indexOf(right.code)
  );
  const links: { code?: string; name: string; href: string }[] = [
    { name: "Dashboard", href: "/dashboard" },
    ...sidebarModules.map((module) => ({
      code: module.code,
      name: module.code === "REPORTS" ? "Report" : module.name,
      href: `/dashboard/${module.slug}`,
    })),
    ...(access.role === "Superadmin" || access.role === "Admin"
      ? [{ name: "User Management", href: "/dashboard/users" }]
      : []),
    ...(access.role === "Superadmin" || access.role === "Admin"
      ? [{ name: "System Settings", href: "/dashboard/system-settings" }]
      : []),
    ...(access.role === "Superadmin"
      ? [{ name: "Audit Log", href: "/dashboard/audit-log" }]
      : []),
  ];

  return (
    <aside className="um-sidebar">
      <Link className="um-brand" href="/dashboard">
        <span aria-hidden="true" className="um-brand-mark">
          H
        </span>
        <span>Hope, Inc. ERP</span>
      </Link>

      <nav aria-label="Main navigation" className="um-side-nav">
        {links.map((link) => (
          link.code === "HR" ? (
            <details
              className="um-side-group"
              key={link.href}
              open={isHRSectionActive}
            >
              <summary
                className={`um-side-link um-side-group-summary${
                  active === link.href ? " um-side-link-active" : ""
                }`}
              >
                {link.name}
              </summary>
              {hrSubmodules.length > 0 && (
                <Link
                  href={link.href}
                  className={`um-side-link um-side-sub-link${
                    active === link.href ? " um-side-link-active" : ""
                  }`}
                  aria-current={active === link.href ? "page" : undefined}
                >
                  Overview
                </Link>
              )}
              <div
                role="group"
                aria-label="Human Resources submodules"
                className="um-side-subnav"
              >
                {hrSubmodules.map((submodule) => {
                  const href = `/dashboard/${submodule.slug}`;
                  return (
                    <Link
                      key={submodule.slug}
                      href={href}
                      className={`um-side-link um-side-sub-link${
                        active === href ? " um-side-link-active" : ""
                      }`}
                      aria-current={active === href ? "page" : undefined}
                    >
                      {submodule.name}
                    </Link>
                  );
                })}
                {canViewDepartments && (
                  <Link
                    href="/dashboard/departments"
                    className={`um-side-link um-side-sub-link${
                      active === "/dashboard/departments"
                        ? " um-side-link-active"
                        : ""
                    }`}
                    aria-current={
                      active === "/dashboard/departments" ? "page" : undefined
                    }
                  >
                    Departments
                  </Link>
                )}
              </div>
            </details>
          ) : link.code === "REPORTS" ? (
            <details
              className="um-side-group"
              key={link.href}
              open={isReportsSectionActive}
            >
              <summary
                className={`um-side-link um-side-group-summary${
                  active === link.href ? " um-side-link-active" : ""
                }`}
              >
                {link.name}
              </summary>
              <Link
                href={link.href}
                className={`um-side-link um-side-sub-link${
                  active === link.href ? " um-side-link-active" : ""
                }`}
                aria-current={active === link.href ? "page" : undefined}
              >
                Overview
              </Link>
              <div
                role="group"
                aria-label="Reports"
                className="um-side-subnav"
              >
                {reports.map((report) => {
                  const href = `/dashboard/reports/${report.slug}`;
                  return (
                    <Link
                      key={report.slug}
                      href={href}
                      className={`um-side-link um-side-sub-link${
                        active === href ? " um-side-link-active" : ""
                      }`}
                      aria-current={active === href ? "page" : undefined}
                    >
                      {report.name}
                    </Link>
                  );
                })}
              </div>
            </details>
          ) : (
            <Link
              key={link.href}
              href={link.href}
              className={`um-side-link${
                active === link.href ? " um-side-link-active" : ""
              }`}
              aria-current={active === link.href ? "page" : undefined}
            >
              {link.name}
            </Link>
          )
        ))}
      </nav>

      <div className="um-sidebar-footer">
        <div className="um-sidebar-account">
          <span aria-hidden="true" className="um-avatar">
            H
          </span>

          <span className="um-account-label">
            <strong>{accountName}</strong>
            <small>{access.role}</small>
          </span>
        </div>

        <LogoutButton />
      </div>
    </aside>
  );
}
