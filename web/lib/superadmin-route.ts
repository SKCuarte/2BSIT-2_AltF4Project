import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { getAdminProvisioningAccess } from "@/lib/admin-provisioning.mjs";
import { createSupabaseAdminClient, getSupabaseServerConfig } from "@/lib/supabase-admin";

async function requireAdministrator(superadminOnly: boolean) {
  const config = getSupabaseServerConfig();
  if (!config) {
    console.error("Administrator route configuration is incomplete.");
    return {
      ok: false as const,
      status: 503,
      error: "Administrator actions are temporarily unavailable.",
    };
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value, options }) => {
          cookieStore.set(name, value, options);
        });
      },
    },
  });
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return {
      ok: false as const,
      status: 401,
      error: "Sign in with an approved administrator account.",
    };
  }

  const admin = createSupabaseAdminClient();
  const access = await getAdminProvisioningAccess(admin, data.user);
  if (access.status === "unavailable") {
    return {
      ok: false as const,
      status: 503,
      error: "Unable to verify administrator access. Please try again.",
    };
  }
  if (access.status !== "allowed" ||
      (access.roleName !== "Admin" && access.roleName !== "Superadmin") ||
      (superadminOnly && access.roleName !== "Superadmin")) {
    return {
      ok: false as const,
      status: 403,
      error: superadminOnly
        ? "Only an approved, active Superadmin may perform this action."
        : "Only an approved, active administrator may perform this action.",
    };
  }

  return { ok: true as const, admin, user: data.user, role: access.roleName };
}

export function requireSuperadmin() {
  return requireAdministrator(true);
}

export function requireUserManager() {
  return requireAdministrator(false);
}
