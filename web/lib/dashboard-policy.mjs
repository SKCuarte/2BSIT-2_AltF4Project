export const MODULES = [
  { code: "CUSTOMER", name: "Customers", slug: "customers", table: "customer", stat: "Active customers" },
  { code: "PRODUCT", name: "Products", slug: "products", table: "product", stat: "Active products" },
  { code: "HR", name: "Human Resources", slug: "human-resources", table: "employee", stat: "Active employee records" },
  { code: "SALES", name: "Sales", slug: "sales", table: "sales", stat: "Active sales" },
  { code: "REPORTS", name: "Reports", slug: "reports" },
];

const API_ROUTE_RULES = [
  { module: "CUSTOMER", path: /^\/api\/customers$/, readable: true, actions: { POST: "ADD" } },
  { module: "CUSTOMER", path: /^\/api\/customers\/[^/]+$/, readable: true, actions: { PATCH: "EDIT", PUT: "EDIT", DELETE: "DELETE" } },
  { module: "PRODUCT", path: /^\/api\/products$/, readable: true, actions: { POST: "ADD" } },
  { module: "PRODUCT", path: /^\/api\/products\/[^/]+$/, readable: true, actions: { PATCH: "EDIT", PUT: "EDIT", DELETE: "DELETE" } },
  { module: "PRODUCT", path: /^\/api\/products\/[^/]+\/prices$/, readable: true, actions: { POST: "ADD_PRICE" } },
  { module: "PRODUCT", path: /^\/api\/products\/[^/]+\/prices\/[^/]+$/, readable: true, actions: { PATCH: "EDIT_PRICE", PUT: "EDIT_PRICE", DELETE: "DELETE_PRICE" } },
  { module: "HR", path: /^\/api\/human-resources$/, readable: true },
  { module: "HR", path: /^\/api\/human-resources\/departments$/, readable: true, actions: { POST: "ADD_DEPARTMENT" } },
  { module: "HR", path: /^\/api\/human-resources\/jobs$/, readable: true, actions: { POST: "ADD_JOB" } },
  { module: "HR", path: /^\/api\/human-resources\/employees$/, readable: true, actions: { POST: "ADD_EMPLOYEE" } },
  { module: "HR", path: /^\/api\/human-resources\/departments\/[^/]+$/, readable: true, actions: { PATCH: "EDIT_DEPARTMENT", PUT: "EDIT_DEPARTMENT", DELETE: "DELETE_DEPARTMENT" } },
  { module: "HR", path: /^\/api\/human-resources\/jobs\/[^/]+$/, readable: true, actions: { PATCH: "EDIT_JOB", PUT: "EDIT_JOB", DELETE: "DELETE_JOB" } },
  { module: "HR", path: /^\/api\/human-resources\/employees\/[^/]+$/, readable: true, actions: { PATCH: "EDIT_EMPLOYEE", PUT: "EDIT_EMPLOYEE", DELETE: "DELETE_EMPLOYEE" } },
  { module: "HR", path: /^\/api\/human-resources\/employees\/[^/]+\/job-history$/, actions: { GET: "VIEW_JOB_HISTORY", HEAD: "VIEW_JOB_HISTORY", POST: "ADD_JOB_HISTORY" } },
  { module: "HR", path: /^\/api\/human-resources\/employees\/[^/]+\/job-history\/[^/]+\/[^/]+$/, actions: { GET: "VIEW_JOB_HISTORY", HEAD: "VIEW_JOB_HISTORY", PATCH: "EDIT_JOB_HISTORY", PUT: "EDIT_JOB_HISTORY", DELETE: "DELETE_JOB_HISTORY" } },
  { module: "SALES", path: /^\/api\/sales$/, readable: true, actions: { POST: "ADD_SALE" } },
  { module: "SALES", path: /^\/api\/sales\/[^/]+$/, readable: true, actions: { PATCH: "EDIT_SALE", PUT: "EDIT_SALE", DELETE: "DELETE_SALE" } },
  { module: "SALES", path: /^\/api\/sales\/[^/]+\/details$/, actions: { GET: "VIEW_SALE_DETAIL", HEAD: "VIEW_SALE_DETAIL", POST: "ADD_SALE_DETAIL" } },
  { module: "SALES", path: /^\/api\/sales\/[^/]+\/details\/[^/]+$/, actions: { GET: "VIEW_SALE_DETAIL", HEAD: "VIEW_SALE_DETAIL", PATCH: "EDIT_SALE_DETAIL", PUT: "EDIT_SALE_DETAIL", DELETE: "DELETE_SALE_DETAIL" } },
  { module: "REPORTS", path: /^\/api\/reports$/, readable: true },
  { module: "REPORTS", path: /^\/api\/reports\/top-customers$/, actions: { GET: "TOP_CUSTOMERS", HEAD: "TOP_CUSTOMERS" } },
  { module: "REPORTS", path: /^\/api\/reports\/product-master-list$/, actions: { GET: "PRODUCT_MASTER_LIST", HEAD: "PRODUCT_MASTER_LIST" } },
  { module: "REPORTS", path: /^\/api\/reports\/top-products$/, actions: { GET: "TOP_PRODUCTS", HEAD: "TOP_PRODUCTS" } },
  { module: "REPORTS", path: /^\/api\/reports\/active-employees$/, actions: { GET: "ACTIVE_EMPLOYEES", HEAD: "ACTIVE_EMPLOYEES" } },
  { module: "REPORTS", path: /^\/api\/reports\/all-employees$/, actions: { GET: "ALL_EMPLOYEES", HEAD: "ALL_EMPLOYEES" } },
  { module: "REPORTS", path: /^\/api\/reports\/employee-job-history$/, actions: { GET: "EMPLOYEE_JOB_HISTORY", HEAD: "EMPLOYEE_JOB_HISTORY" } },
  { module: "REPORTS", path: /^\/api\/reports\/top-sales$/, actions: { GET: "TOP_SALES", HEAD: "TOP_SALES" } },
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

  if (access.role === "Superadmin") {
    return true;
  }

  return access.grants.some((right) =>
    right.module === module &&
    (action === undefined || right.action === action)
  );
}

export function routeRequirement(pathname, method) {
  const match = pathname.match(
    /^\/(?:dashboard|api)\/([^/]+)(?:\/(.*))?$/
  );

  if (!match) return null;

  const entry = MODULES.find((item) => item.slug === match[1]);

  if (!entry) return null;

  if (match[0].startsWith("/dashboard/")) {
    return {
      module: entry.code,
      unsupported: Boolean(match[2]) || !["GET", "HEAD"].includes(method),
    };
  }

  const rule = API_ROUTE_RULES.find(
    (candidate) => candidate.module === entry.code && candidate.path.test(pathname)
  );
  const action = rule?.actions?.[method];

  if (action) return { module: entry.code, action, unsupported: false };

  return {
    module: entry.code,
    unsupported: !rule?.readable || !["GET", "HEAD"].includes(method),
  };
}