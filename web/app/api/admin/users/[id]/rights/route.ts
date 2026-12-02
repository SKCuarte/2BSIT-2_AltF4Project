import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getAdminProvisioningAccess } from "@/lib/admin-provisioning.mjs";
import { getManageableUser } from "@/lib/user-management.mjs";
import {
  loadManagedUserRights,
} from "@/lib/rights-management.mjs";
import { createRightsManagementPostHandler } from "@/lib/rights-management-post.mjs";
import { createSupabaseAdminClient, getSupabaseServerConfig } from "@/lib/supabase-admin";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const config = getSupabaseServerConfig();
  if (!config) {
    console.error("Rights management configuration is incomplete.");
    return NextResponse.json({ error: "Rights management is temporarily unavailable." }, { status: 503 });
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
      },
    },
  });
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Sign in with an approved Admin or Superadmin account." }, { status: 401 });
  }

  const admin = createSupabaseAdminClient();
  const access = await getAdminProvisioningAccess(admin, authData.user.id);
  if (access.status === "unavailable") {
    return NextResponse.json({ error: "Unable to verify administrator access." }, { status: 503 });
  }
  if (access.status !== "allowed") {
    return NextResponse.json({ error: "You are not allowed to view rights." }, { status: 403 });
  }

  const { id } = await params;
  const result = await loadManagedUserRights(admin, access, id);
  if (result.status === "invalid") {
    return NextResponse.json({ error: "Invalid user ID." }, { status: 400 });
  }
  if (result.status === "not_found") {
    return NextResponse.json({ error: "User not found." }, { status: 404 });
  }
  if (result.status === "forbidden" || result.status === "protected") {
    return NextResponse.json({ error: "You are not allowed to manage that account." }, { status: 403 });
  }
  if (result.status !== "ok" || !("modules" in result)) {
    console.error("Rights management query failed:", {
      code: ("code" in result && result.code) || "rights_query_failed",
    });
    return NextResponse.json({ error: "Unable to load permissions. Please try again." }, { status: 503 });
  }

  return NextResponse.json({ modules: result.modules }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const handlePost = createRightsManagementPostHandler({
    async getContext() {
      const config = getSupabaseServerConfig();
      if (!config) {
        console.error("Rights management configuration is incomplete.");
        return {
          status: "response",
          response: NextResponse.json(
            { error: "Rights management is temporarily unavailable." },
            { status: 503 }
          ),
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
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData.user) {
        return {
          status: "response",
          response: NextResponse.json(
            { error: "Sign in with an approved Admin or Superadmin account." },
            { status: 401 }
          ),
        };
      }

      const admin = createSupabaseAdminClient();
      const access = await getAdminProvisioningAccess(admin, authData.user.id);
      if (access.status === "unavailable") {
        return {
          status: "response",
          response: NextResponse.json(
            { error: "Unable to verify administrator access." },
            { status: 503 }
          ),
        };
      }
      if (access.status !== "allowed") {
        return {
          status: "response",
          response: NextResponse.json(
            { error: "You are not allowed to manage rights." },
            { status: 403 }
          ),
        };
      }

      return {
        status: "ok",
        admin,
        roleName: access.roleName,
        authUserId: authData.user.id,
        actorStatus: access.actorStatus,
        actorApprovalStatus: access.actorApprovalStatus,
        actorIsBlocked: access.actorIsBlocked,
      };
    },
    getTarget: (
      admin: ReturnType<typeof createSupabaseAdminClient>,
      actorRole: string,
      targetId: string
    ) =>
      getManageableUser(admin, actorRole, targetId, { allowSuperadminTarget: true }),
    async getActor(
      admin: ReturnType<typeof createSupabaseAdminClient>,
      authUserId: string
    ) {
      return admin
        .from("app_user")
        .select("id")
        .eq("auth_user_id", authUserId)
        .maybeSingle();
    },
    json: (body, init) => NextResponse.json(body, init),
  });
  return handlePost(request, context);
}
