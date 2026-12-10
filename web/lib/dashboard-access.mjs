import { findActiveRoleName, findAuthorizationAccount } from "./role-lookup.mjs";

const PRODUCTION_ACCESS_CACHE_TTL_MS = 5_000;
const productionAccessCache = new Map();

export function clearDashboardAccessCache(authUserId) {
  if (authUserId) {
    productionAccessCache.delete(authUserId);
    return;
  }
  productionAccessCache.clear();
}

/**
 * @returns {Promise<{status: "unavailable" | "forbidden"} | {
 *   status: "ok", role: "User" | "Admin" | "Superadmin",
 *   firstName: string | null, lastName: string | null,
 *   catalogue: {id: string, module: string, action: string, label: string}[],
 *   grants: {id: string, module: string, action: string, label: string}[],
 *   moduleGrants: string[]
 * }>}
 */
export async function loadDashboardAccess(admin, authUserId) {
  if (process.env.NODE_ENV === "production") {
    const cached = productionAccessCache.get(authUserId);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.access;
    }
  }

  const access = await loadDashboardAccessUncached(admin, authUserId);
  if (process.env.NODE_ENV === "production" && access.status === "ok") {
    productionAccessCache.set(authUserId, {
      access,
      expiresAt: Date.now() + PRODUCTION_ACCESS_CACHE_TTL_MS,
    });
  }
  return access;
}

async function loadDashboardAccessUncached(admin, authUserId) {
  const { account, roleColumn, error } = await findAuthorizationAccount(admin, authUserId);
  if (error) {
    console.error("Dashboard account lookup failed:", { code: error.code });
    return { status: "unavailable" };
  }
  if (!account || account.status !== "Active" || account.is_blocked ||
      account.approval_status !== "Approved") return { status: "forbidden" };

  const rolePromise = roleColumn === "role_id"
    ? findActiveRoleName(admin, account.role_id)
    : Promise.resolve({ roleName: account.role, error: null });
  const cataloguePromise = Promise.all([
    admin.from("rights").select("id, module_id, action, label, sort_order", { count: "exact" })
      .eq("status", "Active").order("sort_order"),
    admin.from("module").select("id, code", { count: "exact" }).eq("status", "Active"),
  ]);
  const [roleResult, catalogueResult] = await Promise.all([
    rolePromise,
    cataloguePromise,
  ]);
  if (roleResult.error) {
    console.error("Dashboard role lookup failed:", { code: roleResult.error.code });
    return { status: "unavailable" };
  }
  const role = roleResult.roleName;
  if (!["User", "Admin", "Superadmin"].includes(role)) return { status: "forbidden" };

  const [
    { data: rights, error: rightsError, count: rightsCount },
    { data: modules, error: modulesError, count: modulesCount },
  ] = catalogueResult;
  if (rightsError || modulesError || !Array.isArray(rights) || !Array.isArray(modules) ||
      rightsCount !== rights.length || modulesCount !== modules.length) {
    console.error("Dashboard rights catalogue lookup failed:", {
      code: rightsError?.code ?? modulesError?.code ?? "invalid_catalogue",
    });
    return { status: "unavailable" };
  }
  const activeModules = new Map(modules.map((item) => [String(item.id), item.code]));
  const catalogue = rights.filter((right) => activeModules.has(String(right.module_id))).map((right) => ({
    id: String(right.id),
    module: activeModules.get(String(right.module_id)),
    action: right.action,
    label: right.label,
  }));
  if (catalogue.some((right) => !right.module ||
      typeof right.action !== "string" ||
      typeof right.label !== "string" ||
      !right.label.trim())) {
    console.error("Dashboard rights catalogue is invalid.");
    return { status: "unavailable" };
  }
  const firstName = typeof account.first_name === "string" ? account.first_name : null;
  const lastName = typeof account.last_name === "string" ? account.last_name : null;
  if (role === "Superadmin" || role === "Admin") {
    return {
      status: "ok",
      role,
      firstName,
      lastName,
      catalogue,
      grants: [],
      moduleGrants: [],
    };
  }

  let permissionResult;
  let modulePermissionResult;
  try {
    [permissionResult, modulePermissionResult] = await Promise.all([
      admin.from("user_permission")
        .select("right_id", { count: "exact" })
        .eq("user_id", account.id)
        .eq("status", "Active"),
      admin.from("user_module_access")
        .select("module_id", { count: "exact" })
        .eq("user_id", account.id)
        .eq("status", "Active"),
    ]);
  } catch (error) {
    console.error("Dashboard permission query failed:", {
      code: typeof error?.code === "string" ? error.code : "query_exception",
    });
    return { status: "unavailable" };
  }
  const {
    data: permissions,
    error: permissionError,
    count: permissionCount,
  } = permissionResult;
  const {
    data: modulePermissions,
    error: modulePermissionError,
    count: modulePermissionCount,
  } = modulePermissionResult;
  const moduleAccessUnavailable = modulePermissionError?.code === "PGRST205";
  if (moduleAccessUnavailable) {
    console.error("Dashboard module access lookup failed; module-only access is disabled:", {
      code: modulePermissionError.code,
    });
  }
  if (permissionError || !Array.isArray(permissions) || permissionCount !== permissions.length) {
    console.error("Dashboard permission lookup failed:", {
      code: permissionError?.code ?? "invalid_permissions",
    });
    return { status: "unavailable" };
  }
  if (!moduleAccessUnavailable &&
      (modulePermissionError || !Array.isArray(modulePermissions) ||
       modulePermissionCount !== modulePermissions.length)) {
    console.error("Dashboard module access lookup failed:", {
      code: modulePermissionError?.code ?? "invalid_module_access",
    });
    return { status: "unavailable" };
  }
  const assigned = new Set(permissions.map((item) => String(item.right_id)));
  const assignedModuleIds = new Set(
    (moduleAccessUnavailable ? [] : modulePermissions)
      .map((item) => String(item.module_id))
  );
  return {
    status: "ok",
    role,
    firstName,
    lastName,
    catalogue,
    grants: catalogue.filter((right) => assigned.has(right.id)),
    moduleGrants: modules
      .filter((module) => assignedModuleIds.has(String(module.id)))
      .map((module) => module.code),
  };
}
