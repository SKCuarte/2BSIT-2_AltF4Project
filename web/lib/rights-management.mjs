import { getManageableUser } from "./user-management.mjs";
import { getRightsWritePolicyDecision } from "./rights-management-policy.mjs";

const ACTIVE_MODULE_CODES = new Set([
  "CUSTOMER",
  "PRODUCT",
  "HR",
  "SALES",
  "REPORTS",
  "DEPARTMENT",
]);

const MAX_RIGHTS = 36;
const MAX_MODULES = ACTIVE_MODULE_CODES.size;
const PAGE_SIZE = 1000;

function validId(value) {
  return (
    (typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value > 0) ||
    (typeof value === "string" &&
      /^[1-9]\d*$/.test(value))
  );
}

export async function loadManagedUserRights(admin, actorRole, targetId) {
  const target = await getManageableUser(admin, actorRole, targetId);
  if (target.status !== "ok") return target;
  const implicitSuperadmin = actorRole === "Superadmin" && target.role === "Superadmin";
  if (!implicitSuperadmin && !getRightsWritePolicyDecision({ actorRole, targetRole: target.role }).allowed) {
    return { status: "forbidden" };
  }
  if (target.account.approval_status !== "Approved" || target.account.is_blocked !== false ||
      !target.schema.statusColumn || target.account[target.schema.statusColumn] !== "Active") {
    return { status: "forbidden" };
  }

  const { data: modules, error: moduleError, count: moduleCount } =
    await admin
      .from("module")
      .select("id, code, name, sort_order", { count: "exact" })
      .eq("status", "Active")
      .order("sort_order");

  if (moduleError) {
    return { status: "unavailable", code: moduleError.code };
  }

  const { data: rights, error: rightsError, count: rightsCount } =
    await admin
      .from("rights")
      .select("id, module_id, code, label, sort_order", {
        count: "exact",
      })
      .eq("status", "Active")
      .order("sort_order");

  if (rightsError) {
    return { status: "unavailable", code: rightsError.code };
  }

  if (
    !Array.isArray(modules) ||
    !Array.isArray(rights) ||
    moduleCount !== modules.length ||
    rightsCount !== rights.length ||
    modules.length > MAX_MODULES ||
    rights.length > MAX_RIGHTS ||
    modules.some(
      (item) =>
        !validId(item.id) ||
        typeof item.code !== "string" ||
        !item.code.trim() ||
        typeof item.name !== "string" ||
        !item.name.trim()
    ) ||
    rights.some(
      (item) =>
        !validId(item.id) ||
        !validId(item.module_id) ||
        typeof item.code !== "string" ||
        !item.code.trim() ||
        typeof item.label !== "string" ||
        !item.label.trim()
    )
  ) {
    return {
      status: "unavailable",
      code: "invalid_rights_catalogue",
    };
  }

  const moduleIds = new Set(modules.map((item) => String(item.id)));
  const moduleCodes = new Set(modules.map((item) => item.code));
  const rightIds = new Set(rights.map((item) => String(item.id)));
  const rightCodes = new Set(rights.map((item) => item.code));

  if (
    moduleIds.size !== modules.length ||
    moduleCodes.size !== modules.length ||
    rightIds.size !== rights.length ||
    rightCodes.size !== rights.length ||
    [...moduleCodes].some((code) => !ACTIVE_MODULE_CODES.has(code))
  ) {
    return {
      status: "unavailable",
      code: "invalid_rights_catalogue",
    };
  }

  const activeRights = rights.filter((right) =>
    moduleIds.has(String(right.module_id))
  );

  const activeRightIds = new Set(
    activeRights.map((right) => String(right.id))
  );

  const assigned = new Set();
  const assignedModuleIds = new Set();

  if (activeRights.length > 0 && !implicitSuperadmin) {
    let offset = 0;
    let assignmentCount = null;

    while (true) {
      const { data, error, count } = await admin
        .from("user_permission")
        .select("right_id", { count: "exact" })
        .eq("user_id", targetId)
        .eq("status", "Active")
        .in(
          "right_id",
          activeRights.map((right) => right.id)
        )
        .order("right_id")
        .range(offset, offset + PAGE_SIZE - 1);

      if (
        error ||
        !Array.isArray(data) ||
        !Number.isSafeInteger(count) ||
        count < 0
      ) {
        return {
          status: "unavailable",
          code: error?.code ?? "permission_query_failed",
        };
      }

      if (assignmentCount === null) {
        assignmentCount = count;
      } else if (count !== assignmentCount) {
        return {
          status: "unavailable",
          code: "incomplete_permission_query",
        };
      }

      for (const item of data) {
        if (
          !validId(item.right_id) ||
          !activeRightIds.has(String(item.right_id))
        ) {
          return {
            status: "unavailable",
            code: "invalid_permission_assignment",
          };
        }

        assigned.add(String(item.right_id));
      }

      offset += data.length;

      if (offset >= assignmentCount) break;

      if (data.length === 0) {
        return {
          status: "unavailable",
          code: "incomplete_permission_query",
        };
      }
    }
  }

  if (target.role === "User" && modules.length > 0) {
    let offset = 0;
    let assignmentCount = null;
    const activeModuleIds = new Set(modules.map((module) => String(module.id)));

    while (true) {
      const { data, error, count } = await admin
        .from("user_module_access")
        .select("module_id", { count: "exact" })
        .eq("user_id", targetId)
        .eq("status", "Active")
        .in("module_id", modules.map((module) => module.id))
        .order("module_id")
        .range(offset, offset + PAGE_SIZE - 1);

      if (
        error ||
        !Array.isArray(data) ||
        !Number.isSafeInteger(count) ||
        count < 0
      ) {
        return {
          status: "unavailable",
          code: error?.code ?? "module_access_query_failed",
        };
      }

      if (assignmentCount === null) {
        assignmentCount = count;
      } else if (count !== assignmentCount) {
        return {
          status: "unavailable",
          code: "incomplete_module_access_query",
        };
      }

      for (const item of data) {
        if (
          !validId(item.module_id) ||
          !activeModuleIds.has(String(item.module_id)) ||
          assignedModuleIds.has(String(item.module_id))
        ) {
          return {
            status: "unavailable",
            code: "invalid_module_access_assignment",
          };
        }

        assignedModuleIds.add(String(item.module_id));
      }

      offset += data.length;
      if (offset >= assignmentCount) break;
      if (data.length === 0) {
        return {
          status: "unavailable",
          code: "incomplete_module_access_query",
        };
      }
    }
  }

  const implicitModuleAccess = target.role === "Admin" || target.role === "Superadmin";

  return {
    status: "ok",
    modules: modules.map((module) => ({
      id: String(module.id),
      code: module.code,
      name: module.name,
      moduleAccessAssigned:
        implicitModuleAccess || assignedModuleIds.has(String(module.id)),
      rights: activeRights
        .filter(
          (right) => String(right.module_id) === String(module.id)
        )
        .map((right) => ({
          id: String(right.id),
          code: right.code,
          label: right.label,
          assigned: implicitSuperadmin || assigned.has(String(right.id)),
        })),
    })),
  };
}


