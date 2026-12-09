import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedRedirect } from "@/lib/auth-policy.mjs";
import { loadDashboardAccess } from "@/lib/dashboard-access.mjs";
import { findAppUserStatusColumn } from "@/lib/role-lookup.mjs";
import {
  canAccessJobHistoryData,
  canAccessEmployeeData,
  canAccessJobData,
  canAccessModuleData,
  canAccessReport,
  hasJobModuleAccess,
  hasRight,
  routeRequirement,
} from "@/lib/dashboard-policy.mjs";
import {
  createSupabaseAdminClient,
  getSupabaseServerConfig,
} from "@/lib/supabase-admin";

function copyCookies(source: NextResponse, destination: NextResponse) {
  source.cookies.getAll().forEach((cookie) => {
    destination.cookies.set(cookie);
  });
  return destination;
}

function redirectWithCookies(
  request: NextRequest,
  source: NextResponse,
  pathname: string
) {
  return copyCookies(
    source,
    NextResponse.redirect(new URL(pathname, request.url))
  );
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isApi = pathname.startsWith("/api/");
  const isLoginPage = pathname === "/login";
  const isPublicRegistrationPage = pathname === "/register";
  const isPublicWorkflowPage = pathname === "/approval-pending" || pathname === "/set-password";
  const startupId = process.env.NODE_ENV === "development"
    ? request.headers.get("x-hope-dev-startup")
    : null;
  if (
    pathname === "/" &&
    (request.method === "GET" || request.method === "HEAD") &&
    startupId &&
    request.cookies.get("hope-dev-startup")?.value !== startupId
  ) {
    // The first landing visit must not refresh or sign out an existing session.
    const response = NextResponse.next({ request });
    response.headers.set("Cache-Control", "no-store");
    if (request.method === "GET" && request.headers.get("x-hope-dev-prefetch") !== "1") {
      response.cookies.set("hope-dev-startup", startupId, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: request.nextUrl.protocol === "https:",
        maxAge: 60 * 60 * 24 * 365,
      });
    }
    return response;
  }
  const config = getSupabaseServerConfig();

  if (!config) {
    if (isLoginPage || isPublicRegistrationPage || isPublicWorkflowPage) return NextResponse.next();
    if (isApi) return NextResponse.json({ error: "Access verification is unavailable." }, { status: 503 });
    return NextResponse.redirect(
      new URL("/login?error=configuration", request.url)
    );
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (cookiesToSet) => {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

const { data, error } = await supabase.auth.getUser();

if (!data.user || error) {
  console.error("Proxy authentication check failed:", {
    pathname,
    hasAuthCookie: request.cookies
      .getAll()
      .some(({ name }) => name.includes("-auth-token")),
    hasUser: Boolean(data.user),
    authError: error
      ? {
          name: error.name,
          message: error.message,
          status: error.status,
        }
      : null,
  });
}

if (isPublicWorkflowPage) return response;
if (!data.user || error) {
    if (
      pathname === "/" ||
      isLoginPage ||
      isPublicRegistrationPage ||
      pathname === "/reset-password" ||
      pathname === "/auth/callback" ||
      pathname === "/auth/recovery-callback"
    ) {
      return response;
    }
    if (isApi) {
      return copyCookies(response, NextResponse.json(
        { error: "Sign in required." },
        { status: 401 }
      ));
    }
    return redirectWithCookies(request, response, "/login");
  }

  if (pathname === "/auth/callback") {
    return response;
  }

  const admin = createSupabaseAdminClient();
  const statusSchema = await findAppUserStatusColumn(admin);
  if (statusSchema.error) {
    console.error("Authentication status column lookup failed:", {
      code: statusSchema.error.code ?? "status_lookup_failed",
    });
    if (isLoginPage) return response;
    if (isApi) return copyCookies(response, NextResponse.json({ error: "Access verification is unavailable." }, { status: 503 }));
    return new NextResponse("Unable to verify your account. Please try again.", {
      status: 503,
    });
  }
  const profileColumns = [
    "auth_user_id",
    "is_blocked",
    "approval_status",
    ...(statusSchema.statusColumn ? [statusSchema.statusColumn] : []),
  ].join(", ");
  const { data: profile, error: profileError } = await admin
    .from("app_user")
    .select(profileColumns)
    .eq("auth_user_id", data.user.id)
    .maybeSingle();

  if (profileError) {
    console.error("Authentication profile lookup failed:", {
  name: profileError.name,
  message: profileError.message,
  code: profileError.code,
  details: profileError.details,
  hint: profileError.hint,
});
    if (isLoginPage) return response;
    if (isApi) return copyCookies(response, NextResponse.json({ error: "Access verification is unavailable." }, { status: 503 }));
    return new NextResponse("Unable to verify your account. Please try again.", {
      status: 503,
    });
  }

  const profileRecord =
    typeof profile === "object" && profile !== null
      ? profile as unknown as Record<string, unknown>
      : null;
  const normalizedProfile =
    profileRecord
      ? {
          is_blocked: profileRecord.is_blocked,
          approval_status: profileRecord.approval_status,
          status: statusSchema.statusColumn
            ? (profileRecord.status ?? "Inactive")
            : "Active",
        }
      : profileRecord;

  if (!normalizedProfile && isPublicRegistrationPage && data.user.is_anonymous) {
    return response;
  }

  const decision = getAuthenticatedRedirect(
    pathname,
    normalizedProfile,
    data.user.app_metadata
  );

  if ("redirect" in decision && typeof decision.redirect === "string") {
    if (decision.redirect.startsWith("/login?")) {
      await supabase.auth.signOut({ scope: "local" });
      if (isApi) return copyCookies(response, NextResponse.json(
        { error: decision.redirect === "/login?error=setup_required"
          ? "Complete password setup using the approval email."
          : "Sign in required." },
        { status: decision.redirect === "/login?error=setup_required" ? 403 : 401 }
      ));
      return redirectWithCookies(request, response, decision.redirect);
    }

    if (isApi) return copyCookies(response, NextResponse.json({ error: "Account is not authorized." }, { status: 403 }));
    return redirectWithCookies(request, response, decision.redirect);
  }

  const requirement = routeRequirement(pathname, request.method);
  const isSalesOptions =
    pathname === "/api/sales/options" &&
    (request.method === "GET" || request.method === "HEAD");
  const isInactiveCustomerList =
    pathname === "/api/customers" &&
    request.method === "GET" &&
    request.nextUrl.searchParams.get("deletion")?.toLowerCase() === "inactive";
  const departmentDeletionFilter =
    request.nextUrl.searchParams.get("deletion")?.toLowerCase();
  const isRestrictedDepartmentList =
    pathname === "/api/departments" &&
    request.method === "GET" &&
    (departmentDeletionFilter === "inactive" ||
      departmentDeletionFilter === "all");
  const employeeDeletionFilter =
    request.nextUrl.searchParams.get("deletion")?.toLowerCase();
  const isRestrictedEmployeeList =
    pathname === "/api/employees" &&
    request.method === "GET" &&
    (employeeDeletionFilter === "inactive" ||
      employeeDeletionFilter === "all");
  const jobHistoryDeletionFilter =
    request.nextUrl.searchParams.get("deletion")?.toLowerCase();
  const isRestrictedJobHistoryList =
    pathname === "/api/job-history" &&
    request.method === "GET" &&
    (jobHistoryDeletionFilter === "inactive" ||
      jobHistoryDeletionFilter === "all");
  const isUsers = pathname === "/dashboard/users" || pathname.startsWith("/dashboard/users/");
  const isJobsPage = pathname === "/dashboard/jobs";
  const isJobsApi = pathname === "/api/jobs" || pathname.startsWith("/api/jobs/");
  const isJobHistoryApi =
    pathname === "/api/job-history" ||
    pathname.startsWith("/api/job-history/");
  const isEmployeesApi =
    pathname === "/api/employees" || pathname.startsWith("/api/employees/");
  const isJobHistoryOptions = pathname === "/api/job-history/options";
  const reportSlug = pathname.match(/^\/api\/reports\/([^/]+)$/)?.[1];
  const isReportApi = reportSlug !== undefined;
  const isSettings = ["/dashboard/system-settings", "/api/system-settings"].some(
    (base) => pathname === base || pathname.startsWith(`${base}/`)
  );
  if (requirement || isUsers || isSettings) {
    const access = await loadDashboardAccess(admin, data.user.id);
    if (access.status === "unavailable") {
      return isApi
        ? copyCookies(response, NextResponse.json({ error: "Access verification is unavailable." }, { status: 503 }))
        : new NextResponse("Unable to verify your access. Please try again.", { status: 503 });
    }
    const allowed = access.status === "ok" && (
      requirement ? !requirement.unsupported &&
        (!requirement.adminOnly ||
          access.role === "Admin" ||
          access.role === "Superadmin") &&
        (!isInactiveCustomerList ||
          access.role === "Admin" ||
          access.role === "Superadmin") &&
        (!isRestrictedDepartmentList ||
          access.role === "Admin" ||
          access.role === "Superadmin") &&
        (!isRestrictedEmployeeList ||
          access.role === "Admin" ||
          access.role === "Superadmin") &&
        (!isRestrictedJobHistoryList ||
          access.role === "Admin" ||
          access.role === "Superadmin") &&
        (isApi
          ? isReportApi
            ? canAccessReport(access, reportSlug)
            : isJobsApi || isEmployeesApi || isJobHistoryApi
            ? isEmployeesApi
              ? canAccessEmployeeData(access, requirement.action)
              : isJobsApi
                ? canAccessJobData(access, requirement.action)
                : isJobHistoryOptions
                  ? canAccessJobHistoryData(access, "ADD_JOB_HISTORY") ||
                    canAccessJobHistoryData(access, "EDIT_JOB_HISTORY")
                : canAccessJobHistoryData(access, requirement.action)
            : isSalesOptions
              ? canAccessModuleData(access, "SALES", "ADD_SALE") ||
                canAccessModuleData(access, "SALES", "EDIT_SALE")
              : canAccessModuleData(access, requirement.module, requirement.action)
          : isJobsPage
            ? hasJobModuleAccess(access)
            : hasRight(access, requirement.module, requirement.action)) :
      isUsers ? access.role === "Superadmin" || access.role === "Admin" :
      access.role === "Superadmin"
    );
    if (!allowed) {
      return isApi
        ? copyCookies(response, NextResponse.json({ error: "No access." }, { status: 403 }))
        : redirectWithCookies(request, response, "/no-access");
    }
  }

  return response;
}

export const config = {
  matcher: [
    "/",
    "/login",
    "/register",
    "/auth/callback",
    "/auth/recovery-callback",
    "/approval-pending",
    "/dashboard/:path*",
    "/api/customers/:path*",
    "/api/departments/:path*",
    "/api/jobs/:path*",
    "/api/job-history",
    "/api/job-history/:path*",
    "/api/products/:path*",
    "/api/human-resources/:path*",
    "/api/sales/:path*",
    "/api/reports/:path*",
    "/api/system-settings/:path*",
    "/set-password",
    "/reset-password",
  ],
};
