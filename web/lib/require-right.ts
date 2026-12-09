import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { loadDashboardAccess } from "@/lib/dashboard-access.mjs";
import {
  canAccessEmployeeData,
  canAccessJobHistoryData,
  canAccessJobData,
  canAccessModuleData,
  canAccessReport,
  hasJobModuleAccess,
} from "@/lib/dashboard-policy.mjs";
import { createSupabaseAdminClient, getSupabaseServerConfig } from "@/lib/supabase-admin";

export async function getDashboardAccess(includeAuthUserId = false) {
  const config = getSupabaseServerConfig();
  if (!config) {
    console.error("Dashboard configuration is incomplete.");
    return { status: "unavailable" as const };
  }
  const store = await cookies();
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => values.forEach(({ name, value, options }) => store.set(name, value, options)),
    },
  });
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return { status: "unauthenticated" as const };
  if (data.user.app_metadata?.must_change_password === true) return { status: "password" as const };
  const admin = createSupabaseAdminClient();
  const access = await loadDashboardAccess(admin, data.user.id);
  if (access.status !== "ok") return access;
  return {
    ...access,
    admin,
    ...(includeAuthUserId ? { authUserId: data.user.id } : {}),
  };
}

export async function requireRight(module: string, action?: string) {
  const access = await getDashboardAccess(true);
  if (access.status !== "ok") return access;
  return canAccessModuleData(access, module, action) ? access : { status: "forbidden" as const };
}

export async function requireReportAccess(reportSlug: string) {
  const access = await getDashboardAccess(true);
  if (access.status !== "ok") return access;
  return canAccessReport(access, reportSlug)
    ? access
    : { status: "forbidden" as const };
}

export async function requireJobRight(action?: "ADD_JOB" | "EDIT_JOB" | "DELETE_JOB") {
  const access = await getDashboardAccess(true);
  if (access.status !== "ok") return access;
  return canAccessJobData(access, action)
    ? access
    : { status: "forbidden" as const };
}

export async function requireEmployeeRight(
  action?: "ADD_EMPLOYEE" | "EDIT_EMPLOYEE" | "DELETE_EMPLOYEE"
) {
  const access = await getDashboardAccess(true);
  if (access.status !== "ok") return access;
  return canAccessEmployeeData(access, action)
    ? access
    : { status: "forbidden" as const };
}

export async function requireJobHistoryRight(
  action: "VIEW_JOB_HISTORY" | "ADD_JOB_HISTORY" |
    "EDIT_JOB_HISTORY" | "DELETE_JOB_HISTORY"
) {
  const access = await getDashboardAccess(true);
  if (access.status !== "ok") return access;
  return canAccessJobHistoryData(access, action)
    ? access
    : { status: "forbidden" as const };
}

export async function requireJobHistoryOptionsRight() {
  const access = await getDashboardAccess(true);
  if (access.status !== "ok") return access;
  return canAccessJobHistoryData(access, "ADD_JOB_HISTORY") ||
    canAccessJobHistoryData(access, "EDIT_JOB_HISTORY")
    ? access
    : { status: "forbidden" as const };
}

export async function requireHRModuleAccess() {
  const access = await getDashboardAccess();
  if (access.status !== "ok") return access;
  return hasJobModuleAccess(access)
    ? access
    : { status: "forbidden" as const };
}
