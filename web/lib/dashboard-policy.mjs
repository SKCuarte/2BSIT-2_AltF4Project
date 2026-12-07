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
  return (
    module === "CUSTOMER" ||
    module === "PRODUCT" ||
    access.role !== "Admin"
  ) &&
    hasRight(access, module, action);
}

export function routeRequirement(pathname, method) {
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