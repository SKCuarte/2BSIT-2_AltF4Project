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
    description: "Jobs, departments, employees, and job history management.",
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
];

export function hasRight(access, module, action) {
  if (!MODULES.some((item) => item.code === module)) return false;

  if (
    action !== undefined &&
    (typeof action !== "string" || action.length === 0)
  ) {
    return false;
  }

  if (
    !access.catalogue.some((right) =>
      right.module === module &&
      (action === undefined || right.action === action)
    )
  ) {
    return false;
  }

  if (access.role === "Superadmin" || access.role === "Admin") {
    return true;
  }

  return access.grants.some((right) =>
    right.module === module &&
    (action === undefined || right.action === action)
  );
}

export function getEffectiveModuleRights(access, module) {
  if (!MODULES.some((item) => item.code === module)) return [];

  const catalogue = Array.isArray(access.catalogue)
    ? access.catalogue.filter((right) => right.module === module)
    : [];
  if (!hasRight(access, module)) return [];
  if (access.role === "Admin" || access.role === "Superadmin") return catalogue;

  const assignedIds = new Set(
    (Array.isArray(access.grants) ? access.grants : []).map((right) => right.id)
  );
  return catalogue.filter((right) => assignedIds.has(right.id));
}

export function canAccessModuleData(access, module, action) {
  return access.role !== "Admin" && hasRight(access, module, action);
}

export function routeRequirement(pathname, method) {
  const match = pathname.match(
    /^\/(?:dashboard|api)\/([^/]+)(?:\/(.*))?$/
  );

  if (!match) return null;

  const entry = MODULES.find((item) => item.slug === match[1]);

  if (!entry) return null;

  return {
    module: entry.code,
    // Future nested routes and mutations must be explicitly mapped to an action.
    unsupported: Boolean(match[2]) || !["GET", "HEAD"].includes(method),
  };
}