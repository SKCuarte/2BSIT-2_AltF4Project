
"use client";

import { useState } from "react";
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

type SidebarSection = "HR" | "REPORTS";

type SidebarNavigationState = {
  active: string;
  expandedSection: SidebarSection | null;
};

function getActiveSection(active: string): SidebarSection | null {
  if (active.startsWith("/dashboard/reports")) return "REPORTS";
  if (
    [
      "/dashboard/human-resources",
      "/dashboard/employees",
      "/dashboard/jobs",
      "/dashboard/departments",
    ].includes(active)
  ) {
    return "HR";
  }
  return null;
}

export function DashboardSidebar({
  access,
  active,
}: {
  access: Access;
  active: string;
}) {
  const activeSection = getActiveSection(active);
  const [navigationState, setNavigationState] = useState<SidebarNavigationState>({
    active,
    expandedSection: null,
  });
  if (navigationState.active !== active) {
    setNavigationState({
      active,
      expandedSection:
        navigationState.expandedSection === activeSection
          ? navigationState.expandedSection
          : null,
    });
  }
  const expandedSection = navigationState.active === active
    ? navigationState.expandedSection
    : navigationState.expandedSection === activeSection
      ? navigationState.expandedSection
      : null;
  const setExpandedSection = (section: SidebarSection | null) => {
    setNavigationState((current) => ({ ...current, expandedSection: section }));
  };

  const accountName = [
    access.firstName?.trim() ?? "",
    access.lastName?.trim() ?? "",
  ].filter(Boolean).join(" ") || "Hope, Inc. Account";

  const hrSubmodules = getAccessibleHRSubmodules(access);
  const reports = getAccessibleReports(access);
  const canViewDepartments = hasModuleAccess(access, "DEPARTMENT");
  const showHRGroup = hrSubmodules.length > 0 || canViewDepartments;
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
      name: module.code === "REPORTS" ? "Reports" : module.name,
      href: `/dashboard/${module.slug}`,
    })),
    ...(access.role === "Superadmin" || access.role === "Admin"
      ? [{ name: "User Management", href: "/dashboard/users" }]
      : []),
    ...(access.role === "Superadmin" || access.role === "Admin"
      ? [{ name: "System Settings", href: "/dashboard/system-settings" }]
      : []),
  ];

  return (
    <aside className="um-sidebar">
      <Link
        className="um-brand"
        href="/dashboard"
        onClick={() => setExpandedSection(null)}
      >
        <span aria-hidden="true" className="um-brand-mark">
          H
        </span>
        <span>Hope, Inc. ERP</span>
      </Link>

      <nav aria-label="Main navigation" className="um-side-nav">
        {links.map((link) => (
          link.code === "HR" ? (
            <div className="um-side-group" key={link.href}>
              <button
                type="button"
                className={`um-side-link um-side-toggle${
                  active === link.href ? " um-side-link-active" : ""
                }`}
                aria-expanded={expandedSection === "HR"}
                aria-controls="hr-subnav"
                aria-current={active === link.href ? "page" : undefined}
                onClick={() =>
                  setExpandedSection(expandedSection === "HR" ? null : "HR")
                }
              >
                {link.name}
              </button>
              <div
                id="hr-subnav"
                role="group"
                aria-label="Human Resources submodules"
                className="um-side-subnav"
                hidden={expandedSection !== "HR"}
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
            </div>
          ) : link.code === "REPORTS" ? (
            <div className="um-side-group" key={link.href}>
              <button
                type="button"
                className={`um-side-link um-side-toggle${
                  active === link.href ? " um-side-link-active" : ""
                }`}
                aria-expanded={expandedSection === "REPORTS"}
                aria-controls="reports-subnav"
                aria-current={active === link.href ? "page" : undefined}
                onClick={() =>
                  setExpandedSection(
                    expandedSection === "REPORTS" ? null : "REPORTS"
                  )
                }
              >
                {link.name}
              </button>
              <div
                id="reports-subnav"
                role="group"
                aria-label="Reports"
                className="um-side-subnav"
                hidden={expandedSection !== "REPORTS"}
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
            </div>
          ) : (
            <Link
              key={link.href}
              href={link.href}
              className={`um-side-link${
                active === link.href ? " um-side-link-active" : ""
              }`}
              aria-current={active === link.href ? "page" : undefined}
              onClick={() => setExpandedSection(null)}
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
