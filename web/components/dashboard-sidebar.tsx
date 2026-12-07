
import Link from "next/link";
import { hasRight, MODULES } from "@/lib/dashboard-policy.mjs";
import { LogoutButton } from "@/components/logout-button";

type Access = {
  role: string;
  firstName: string | null;
  lastName: string | null;
  catalogue: { module: string; action: string }[];
  grants: { module: string; action: string }[];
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

  const links = [
    { name: "Dashboard", href: "/dashboard" },
    ...MODULES.filter((module) => access.role === "Admin" || hasRight(access, module.code)).map((module) => ({
      name: module.code === "CUSTOMER" ? "Customer" : module.name,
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
      <Link className="um-brand" href="/dashboard">
        <span aria-hidden="true" className="um-brand-mark">
          H
        </span>
        <span>Hope, Inc. ERP</span>
      </Link>

      <nav aria-label="Main navigation" className="um-side-nav">
        {links.map((link) => (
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
