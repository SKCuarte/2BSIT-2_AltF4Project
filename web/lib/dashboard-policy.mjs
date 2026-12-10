export const MODULES = [
  {
    code: "CUSTOMER",
    name: "Customers",
    slug: "customers",
    description: "Customer information management.",
  },
  {
    code: "PRODUCT",
    name: "Products",
    slug: "products",
    description: "Product catalogue and pricing management.",
  },
  {
    code: "HR",
    name: "Human Resources",
    slug: "human-resources",
    description: "Employees, jobs, and job history management.",
  },
  {
    code: "SALES",
    name: "Sales",
    slug: "sales",
    description: "Sales transactions and sales detail operations.",
  },
  {
    code: "REPORTS",
    name: "Reports",
    slug: "reports",
    description: "Customer, product, employee, job history, and sales reports.",
  },
  {
    code: "DEPARTMENT",
    name: "Departments",
    slug: "departments",
    description: "Department information management.",
  },
];

/** @type {Array<{slug: "employees" | "jobs", name: string, module: "HR"}>} */
export const HR_SUBMODULES = [
  { slug: "employees", name: "Employees", module: "HR" },
  { slug: "jobs", name: "Jobs", module: "HR" },
];

/** @type {Array<{
 *   slug: "product-master-list" | "active-employees" | "all-employees" |
 *     "employee-job-history" | "top-customers" | "top-products" | "top-sales",
 *   name: string,
 *   action: "PRODUCT_MASTER_LIST" | "ACTIVE_EMPLOYEES" | "ALL_EMPLOYEES" |
 *     "EMPLOYEE_JOB_HISTORY" | "TOP_CUSTOMERS" | "TOP_PRODUCTS" | "TOP_SALES"
 * }>} */
export const REPORTS = [
  {
    slug: "product-master-list",
    name: "Product Master List",
    action: "PRODUCT_MASTER_LIST",
  },
  {
    slug: "active-employees",
    name: "Active Employees",
    action: "ACTIVE_EMPLOYEES",
  },
  {
    slug: "all-employees",
    name: "All Employees",
    action: "ALL_EMPLOYEES",
  },
  {
    slug: "employee-job-history",
    name: "Employee Job History",
    action: "EMPLOYEE_JOB_HISTORY",
  },
  {
    slug: "top-customers",
    name: "Top Customers",
    action: "TOP_CUSTOMERS",
  },
  {
    slug: "top-products",
    name: "Top Products",
    action: "TOP_PRODUCTS",
  },
  {
    slug: "top-sales",
    name: "Top Sales",
    action: "TOP_SALES",
  },
];

const DEPARTMENT_ACTIONS = [
  { action: "ADD_DEPARTMENT", label: "Add Department" },
  { action: "EDIT_DEPARTMENT", label: "Edit Department" },
  { action: "DELETE_DEPARTMENT", label: "Delete Department" },
];

const JOB_ACTIONS = [
  { action: "ADD_JOB", label: "Add Job" },
  { action: "EDIT_JOB", label: "Edit Job" },
  { action: "DELETE_JOB", label: "Delete Job" },
];

const EMPLOYEE_ACTIONS = [
  { action: "ADD_EMPLOYEE", label: "Add Employee" },
  { action: "EDIT_EMPLOYEE", label: "Edit Employee" },
  { action: "DELETE_EMPLOYEE", label: "Delete Employee" },
];

const JOB_HISTORY_ACTIONS = [
  { action: "VIEW_JOB_HISTORY", label: "View Job History" },
  { action: "ADD_JOB_HISTORY", label: "Add Job History" },
  { action: "EDIT_JOB_HISTORY", label: "Edit Job History" },
  { action: "DELETE_JOB_HISTORY", label: "Delete Job History" },
];

export function hasJobModuleAccess(access) {
  if (access.role === "Superadmin" || access.role === "Admin") {
    return true;
  }
  return hasModuleAccess(access, "HR");
}

export function hasJobRight(access, action) {
  if (action === undefined) {
    return hasJobModuleAccess(access);
  }
  if (!JOB_ACTIONS.some((right) => right.action === action)) {
    return false;
  }
  if (access.role === "Superadmin" || access.role === "Admin") {
    return true;
  }
  return (
    Array.isArray(access.grants) &&
    access.grants.some((right) =>
      right.module === "HR" && right.action === action
    )
  );
}

export function canAccessJobData(access, action) {
  if (access.status && access.status !== "ok") return false;
  return action === undefined
    ? hasJobModuleAccess(access)
    : hasJobModuleAccess(access) && hasJobRight(access, action);
}

export function hasEmployeeRight(access, action) {
  if (action === undefined) return hasJobModuleAccess(access);
  if (!EMPLOYEE_ACTIONS.some((right) => right.action === action)) return false;
  if (access.role === "Superadmin" || access.role === "Admin") return true;
  return (
    Array.isArray(access.grants) &&
    access.grants.some((right) =>
      right.module === "HR" && right.action === action
    )
  );
}

export function canAccessEmployeeData(access, action) {
  if (access.status && access.status !== "ok") return false;
  return action === undefined
    ? hasJobModuleAccess(access)
    : hasJobModuleAccess(access) && hasEmployeeRight(access, action);
}

export function hasJobHistoryRight(access, action) {
  if (action === undefined) return hasJobModuleAccess(access);
  if (!JOB_HISTORY_ACTIONS.some((right) => right.action === action)) {
    return false;
  }
  if (!access.catalogue?.some((right) =>
    right.module === "HR" && right.action === action
  )) {
    return false;
  }
  if (access.role === "Admin" || access.role === "Superadmin") return true;
  return (
    Array.isArray(access.grants) &&
    access.grants.some((right) =>
      right.module === "HR" && right.action === action
    )
  );
}

export function canAccessJobHistoryData(access, action) {
  if (access.status && access.status !== "ok") return false;
  return action === undefined
    ? hasJobModuleAccess(access)
    : hasJobModuleAccess(access) && hasJobHistoryRight(access, action);
}

export function getHRSubmodule(slug) {
  return HR_SUBMODULES.find((submodule) => submodule.slug === slug) ?? null;
}

export function hasModuleAccess(access, module) {
  if (!MODULES.some((item) => item.code === module)) return false;

  if (
    module === "DEPARTMENT" &&
    (access.role === "Superadmin" || access.role === "Admin")
  ) {
    return true;
  }

  if (
    !Array.isArray(access.catalogue) ||
    !access.catalogue.some((right) =>
      right.module === module
    )
  ) {
    return false;
  }

  if (access.role === "Superadmin" || access.role === "Admin") {
    return true;
  }

  return (
    (Array.isArray(access.moduleGrants) &&
      access.moduleGrants.includes(module)) ||
    access.grants.some((right) => right.module === module)
  );
}

export function getAccessibleHRSubmodules(access) {
  return HR_SUBMODULES.filter((submodule) =>
    hasModuleAccess(access, submodule.module)
  );
}

export function resolveHRSubmodule(rememberedSlug, accessibleSubmodules) {
  const supportedSlugs = new Set(HR_SUBMODULES.map((submodule) => submodule.slug));
  const accessibleSlugs = new Set(
    accessibleSubmodules.filter((slug) => supportedSlugs.has(slug))
  );

  if (
    supportedSlugs.has(rememberedSlug) &&
    accessibleSlugs.has(rememberedSlug)
  ) {
    return rememberedSlug;
  }

  return ["employees", "jobs"].find((slug) =>
    accessibleSlugs.has(slug)
  ) ?? null;
}

export function hasRight(access, module, action) {
  if (!MODULES.some((item) => item.code === module)) return false;

  if (action === undefined) return hasModuleAccess(access, module);
  if (typeof action !== "string" || action.length === 0) return false;
  if (
    module === "DEPARTMENT" &&
    (access.role === "Superadmin" || access.role === "Admin") &&
    DEPARTMENT_ACTIONS.some((right) => right.action === action)
  ) {
    return true;
  }
  if (!access.catalogue.some((right) =>
    right.module === module && right.action === action
  )) return false;
  if (access.role === "Superadmin" || access.role === "Admin") return true;
  return access.grants.some((right) =>
    right.module === module && right.action === action
  );
}

export function canAccessReport(access, slug) {
  const report = REPORTS.find((item) => item.slug === slug);
  return Boolean(report && hasRight(access, "REPORTS", report.action));
}

export function getAccessibleReports(access) {
  return REPORTS.filter((report) => canAccessReport(access, report.slug));
}

export function getDashboardSidebarAccess(access) {
  return {
    role: access.role,
    firstName: access.firstName,
    lastName: access.lastName,
    catalogue: access.catalogue,
    grants: access.grants,
    moduleGrants: access.moduleGrants,
  };
}

export function getEffectiveModuleRights(access, module) {
  if (!MODULES.some((item) => item.code === module)) return [];

  const catalogue = Array.isArray(access.catalogue)
    ? access.catalogue.filter((right) => right.module === module)
    : [];
  if (!hasModuleAccess(access, module)) return [];
  if (access.role === "Admin" || access.role === "Superadmin") {
    if (module === "DEPARTMENT" && catalogue.length === 0) {
      return DEPARTMENT_ACTIONS.map((right, index) => ({
        id: `department-${index}`,
        module: "DEPARTMENT",
        action: right.action,
        label: right.label,
      }));
    }
    return catalogue;
  }

  const assignedIds = new Set(
    (Array.isArray(access.grants) ? access.grants : []).map((right) => right.id)
  );
  return catalogue.filter((right) => assignedIds.has(right.id));
}

export function canAccessModuleData(access, module, action) {
  return (
    module === "CUSTOMER" ||
    module === "PRODUCT" ||
    module === "DEPARTMENT" ||
    module === "SALES" ||
    access.role !== "Admin"
  ) &&
    (action === undefined
      ? hasModuleAccess(access, module)
      : hasModuleAccess(access, module) && hasRight(access, module, action));
}

/**
 * @returns {{module: string, action?: string, adminOnly?: boolean, unsupported: boolean} | null}
 */
export function routeRequirement(pathname, method) {
  const reportRoute = pathname.match(
    /^\/(?:dashboard|api)\/reports\/([^/]+)$/
  );
  if (reportRoute) {
    const report = REPORTS.find((item) => item.slug === reportRoute[1]);
    if (!report) return { module: "REPORTS", unsupported: true };
    return {
      module: "REPORTS",
      action: report.action,
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }

  if (pathname === "/dashboard/sales/new") {
    return {
      module: "SALES",
      action: "ADD_SALE",
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }
  if (/^\/dashboard\/sales\/[^/]+\/edit$/.test(pathname)) {
    return {
      module: "SALES",
      action: "EDIT_SALE",
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }
  if (/^\/dashboard\/sales\/[^/]+$/.test(pathname)) {
    return {
      module: "SALES",
      action: "VIEW_SALE_DETAIL",
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }
  if (pathname === "/api/sales/options") {
    return {
      module: "SALES",
      ...(method === "GET" || method === "HEAD"
        ? { action: "ADD_SALE" }
        : {}),
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }
  if (pathname === "/api/sales") {
    const action = method === "POST" ? "ADD_SALE" : undefined;
    return {
      module: "SALES",
      ...(action ? { action } : {}),
      unsupported: !["GET", "HEAD", "POST"].includes(method),
    };
  }
  if (/^\/api\/sales\/[^/]+$/.test(pathname)) {
    if (method === "PATCH") {
      return {
        module: "SALES",
        action: "DELETE_SALE",
        adminOnly: true,
        unsupported: false,
      };
    }
    const actions = {
      GET: "EDIT_SALE",
      HEAD: "EDIT_SALE",
      PUT: "EDIT_SALE",
      DELETE: "DELETE_SALE",
    };
    return {
      module: "SALES",
      ...(actions[method] ? { action: actions[method] } : {}),
      unsupported: !Object.hasOwn(actions, method),
    };
  }
  if (/^\/api\/sales\/[^/]+\/details$/.test(pathname)) {
    const actions = { POST: "ADD_SALE_DETAIL" };
    return {
      module: "SALES",
      ...(method === "GET" || method === "HEAD"
        ? { action: "VIEW_SALE_DETAIL" }
        : actions[method]
          ? { action: actions[method] }
          : {}),
      unsupported: !["GET", "HEAD", "POST"].includes(method),
    };
  }
  if (/^\/api\/sales\/[^/]+\/details\/[^/]+$/.test(pathname)) {
    if (method === "PATCH") {
      return {
        module: "SALES",
        action: "DELETE_SALE_DETAIL",
        adminOnly: true,
        unsupported: false,
      };
    }
    const actions = {
      PUT: "EDIT_SALE_DETAIL",
      DELETE: "DELETE_SALE_DETAIL",
    };
    return {
      module: "SALES",
      ...(actions[method] ? { action: actions[method] } : {}),
      unsupported: !Object.hasOwn(actions, method),
    };
  }
  if (/^\/api\/sales\/[^/]+\/payments$/.test(pathname)) {
    const isRead = method === "GET" || method === "HEAD";
    return {
      module: "SALES",
      ...(isRead ? { action: "VIEW_SALE_DETAIL" } : {}),
      ...(method === "POST" ? { adminOnly: true } : {}),
      unsupported: !isRead && method !== "POST",
    };
  }
  if (/^\/api\/sales\/[^/]+\/payments\/[^/]+$/.test(pathname)) {
    if (["PUT", "DELETE", "PATCH"].includes(method)) {
      return {
        module: "SALES",
        adminOnly: true,
        unsupported: false,
      };
    }
    return { module: "SALES", unsupported: true };
  }

  if (pathname === "/dashboard/human-resources") {
    return {
      module: "HR",
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }

  if (pathname === "/dashboard/employees" || pathname === "/dashboard/jobs") {
    return {
      module: "HR",
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }

  if (pathname === "/dashboard/job-history") {
    return {
      module: "HR",
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }

  if (pathname === "/api/job-history/options") {
    return {
      module: "HR",
      unsupported: !["GET", "HEAD"].includes(method),
    };
  }

  if (pathname === "/api/job-history") {
    const actions = {
      POST: "ADD_JOB_HISTORY",
    };
    return {
      module: "HR",
      ...(["GET", "HEAD"].includes(method)
        ? { action: "VIEW_JOB_HISTORY" }
        : actions[method]
          ? { action: actions[method] }
          : {}),
      unsupported: !["GET", "HEAD", "POST"].includes(method),
    };
  }

  if (/^\/api\/job-history\/[^/]+\/[^/]+\/[^/]+$/.test(pathname)) {
    if (method === "PUT") {
      return { module: "HR", action: "EDIT_JOB_HISTORY", unsupported: false };
    }
    if (method === "DELETE") {
      return { module: "HR", action: "DELETE_JOB_HISTORY", unsupported: false };
    }
    if (method === "PATCH") {
      return {
        module: "HR",
        action: "DELETE_JOB_HISTORY",
        adminOnly: true,
        unsupported: false,
      };
    }
    return { module: "HR", unsupported: true };
  }

  if (pathname === "/api/employees") {
    return {
      module: "HR",
      ...(method === "POST" ? { action: "ADD_EMPLOYEE" } : {}),
      unsupported: !["GET", "HEAD", "POST"].includes(method),
    };
  }

  if (/^\/api\/employees\/[^/]+$/.test(pathname)) {
    if (method === "PUT") {
      return { module: "HR", action: "EDIT_EMPLOYEE", unsupported: false };
    }
    if (method === "DELETE") {
      return { module: "HR", action: "DELETE_EMPLOYEE", unsupported: false };
    }
    if (method === "PATCH") {
      return {
        module: "HR",
        action: "DELETE_EMPLOYEE",
        adminOnly: true,
        unsupported: false,
      };
    }
    return { module: "HR", unsupported: true };
  }

  if (pathname === "/api/jobs" && ["GET", "HEAD", "POST", "PUT"].includes(method)) {
    const actions = {
      POST: "ADD_JOB",
      PUT: "EDIT_JOB",
    };
    return {
      module: "HR",
      ...(actions[method] ? { action: actions[method] } : {}),
      unsupported: false,
    };
  }

  if (/^\/api\/jobs\/[^/]+$/.test(pathname)) {
    if (method === "DELETE") {
      return { module: "HR", action: "DELETE_JOB", unsupported: false };
    }
    if (method === "PATCH") {
      return {
        module: "HR",
        action: "DELETE_JOB",
        adminOnly: true,
        unsupported: false,
      };
    }
    return { module: "HR", unsupported: true };
  }

  if (pathname === "/api/job-history" || /^\/api\/job-history\/[^/]+/.test(pathname)) {
    if (method === "GET" || method === "HEAD") {
      return { module: "HR", action: "VIEW_JOB_HISTORY", unsupported: false };
    }
    if (method === "POST") {
      return { module: "HR", action: "ADD_JOB_HISTORY", unsupported: false };
    }
    if (method === "PUT") {
      return { module: "HR", action: "EDIT_JOB_HISTORY", unsupported: false };
    }
    if (method === "DELETE" || method === "PATCH") {
      return { module: "HR", action: "DELETE_JOB_HISTORY", unsupported: false };
    }
    return { module: "HR", unsupported: true };
  }

  const match = pathname.match(
    /^\/(?:dashboard|api)\/([^/]+)(?:\/(.*))?$/
  );

  if (!match) return null;

  const entry = MODULES.find((item) => item.slug === match[1]);

  if (!entry) return null;

  if (entry.code === "CUSTOMER" && pathname.startsWith("/api/")) {
    if (/^\/api\/customers\/[^/]+$/.test(pathname)) {
      if (method === "DELETE") {
        return {
          module: entry.code,
          action: "DELETE",
          unsupported: false,
        };
      }
      if (method === "PATCH") {
        return {
          module: entry.code,
          action: "DELETE",
          adminOnly: true,
          unsupported: false,
        };
      }
      return { module: entry.code, unsupported: true };
    }
  }

  if (entry.code === "PRODUCT" && pathname.startsWith("/api/")) {
    if (/^\/api\/products\/[^/]+$/.test(pathname)) {
      if (method === "DELETE") {
        return {
          module: entry.code,
          action: "DELETE",
          unsupported: false,
        };
      }
      if (method === "PATCH") {
        return {
          module: entry.code,
          action: "DELETE",
          adminOnly: true,
          unsupported: false,
        };
      }
      return { module: entry.code, unsupported: true };
    }
    if (/^\/api\/products\/[^/]+\/price-history$/.test(pathname)) {
      const priceHistoryActions = {
        POST: "ADD_PRICE",
      };
      const action = priceHistoryActions[method];
      const supported = ["GET", "HEAD"].includes(method) || Boolean(action);
      return {
        module: entry.code,
        ...(action ? { action } : {}),
        unsupported: !supported,
      };
    }
    if (/^\/api\/products\/[^/]+\/price-history\/[^/]+$/.test(pathname)) {
      if (method === "PUT") {
        return {
          module: entry.code,
          action: "EDIT_PRICE",
          unsupported: false,
        };
      }
      if (method === "DELETE") {
        return {
          module: entry.code,
          action: "DELETE_PRICE",
          unsupported: false,
        };
      }
      if (method === "PATCH") {
        return {
          module: entry.code,
          action: "DELETE_PRICE",
          adminOnly: true,
          unsupported: false,
        };
      }
      return { module: entry.code, unsupported: true };
    }
  }

  if (entry.code === "DEPARTMENT" && pathname.startsWith("/api/")) {
    if (/^\/api\/departments\/[^/]+$/.test(pathname)) {
      if (method === "DELETE") {
        return {
          module: entry.code,
          action: "DELETE_DEPARTMENT",
          unsupported: false,
        };
      }
      if (method === "PATCH") {
        return {
          module: entry.code,
          action: "DELETE_DEPARTMENT",
          adminOnly: true,
          unsupported: false,
        };
      }
      return { module: entry.code, unsupported: true };
    }

    if (!match[2]) {
      const departmentActions = {
        POST: "ADD_DEPARTMENT",
        PUT: "EDIT_DEPARTMENT",
      };
      const action = departmentActions[method];
      const supported = ["GET", "HEAD"].includes(method) || Boolean(action);
      return {
        module: entry.code,
        ...(action ? { action } : {}),
        unsupported: !supported,
      };
    }
  }

  if (entry.code === "CUSTOMER" && pathname.startsWith("/api/") && !match[2]) {
    const customerActions = {
      POST: "ADD",
      PUT: "EDIT",
      PATCH: "EDIT",
      DELETE: "DELETE",
    };
    const action = customerActions[method];
    const supported = ["GET", "HEAD"].includes(method) || Boolean(action);
    return {
      module: entry.code,
      ...(action ? { action } : {}),
      unsupported: !supported,
    };
  }

  if (entry.code === "PRODUCT" && pathname.startsWith("/api/") && !match[2]) {
    const productActions = {
      POST: "ADD",
      PUT: "EDIT",
    };
    const action = productActions[method];
    const supported = ["GET", "HEAD"].includes(method) || Boolean(action);
    return {
      module: entry.code,
      ...(action ? { action } : {}),
      unsupported: !supported,
    };
  }

  return {
    module: entry.code,
    // Other module writes and nested routes must be explicitly mapped.
    unsupported: Boolean(match[2]) || !["GET", "HEAD"].includes(method),
  };
}