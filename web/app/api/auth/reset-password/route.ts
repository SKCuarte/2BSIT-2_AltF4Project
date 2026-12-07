import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { getProfileAccessIssue, MUST_CHANGE_PASSWORD_KEY } from "@/lib/auth-policy.mjs";
import { hasRecoveryClaim } from "@/lib/password-recovery.mjs";
import { createSupabaseAdminClient, getSupabaseServerConfig } from "@/lib/supabase-admin";

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization");
  const match = authorization?.match(/^Bearer ([A-Za-z0-9._-]+)$/);
  if (!match) {
    return NextResponse.json({ error: "A recovery session is required." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid password update request." }, { status: 400 });
  }
  if (
    typeof body !== "object" || body === null || Array.isArray(body) ||
    !("password" in body) || typeof body.password !== "string" ||
    body.password.length < 8 || body.password.length > 128
  ) {
    return NextResponse.json({ error: "Enter a valid password." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key || !getSupabaseServerConfig()) {
    console.error("Password recovery Auth configuration is incomplete.");
    return NextResponse.json({ error: "Password recovery is unavailable." }, { status: 503 });
  }

  const token = match[1];
  const auth = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  }).auth;

  try {
    const { data, error } = await auth.getClaims(token);
    const claims = data?.claims;
    if (
      error || !hasRecoveryClaim(claims) || typeof claims?.sub !== "string" ||
      claims?.iss !== `${url.replace(/\/$/, "")}/auth/v1` ||
      !(claims.aud === "authenticated" ||
        (Array.isArray(claims.aud) && claims.aud.includes("authenticated"))) ||
      claims.role !== "authenticated"
    ) {
      return NextResponse.json({ error: "A valid recovery session is required." }, { status: 403 });
    }

    const admin = createSupabaseAdminClient();
    const { data: profile, error: profileError } = await admin
      .from("app_user")
      .select("auth_user_id, is_blocked, approval_status, status")
      .eq("auth_user_id", claims.sub)
      .maybeSingle();
    if (profileError) {
      console.error("Recovery profile lookup failed:", { code: profileError.code });
      return NextResponse.json({ error: "Password recovery is unavailable." }, { status: 503 });
    }
    const { data: authUser, error: authUserError } = await admin.auth.admin.getUserById(claims.sub);
    if (authUserError || !authUser.user) {
      console.error("Recovery Auth lookup failed:", { code: authUserError?.status ?? "auth_user_not_found" });
      return NextResponse.json({ error: "Password recovery is unavailable." }, { status: 503 });
    }
    if (getProfileAccessIssue(profile) || authUser.user.app_metadata?.[MUST_CHANGE_PASSWORD_KEY] === true) {
      return NextResponse.json(
        { error: "This account cannot reset its password. Contact the administrator." },
        { status: 403 }
      );
    }

    const response = await fetch(`${url.replace(/\/$/, "")}/auth/v1/user`, {
      method: "PUT",
      headers: {
        apikey: key,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ password: body.password }),
      cache: "no-store",
    });
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        return NextResponse.json({ error: "A valid recovery session is required." }, { status: 403 });
      }
      console.error("Recovery password update failed:", { status: response.status });
      if (response.status >= 500 || response.status === 408) {
        return NextResponse.json(
          { error: "The update could not be confirmed. Try signing in before retrying." },
          { status: 503 }
        );
      }
      return NextResponse.json({ error: "Unable to update your password. Please try again." }, { status: 400 });
    }

    let sessionClosed = false;
    try {
      const { error: signOutError } = await auth.admin.signOut(token, "local");
      sessionClosed = !signOutError || signOutError.status === 401 || signOutError.status === 404;
      if (!sessionClosed) {
        console.error("Recovery session revocation failed:", { status: signOutError?.status });
      }
    } catch {
      console.error("Recovery session revocation is unavailable.");
    }

    return NextResponse.json({ updated: true, sessionClosed });
  } catch {
    console.error("Recovery password update outcome could not be confirmed.");
    return NextResponse.json(
      { error: "The update could not be confirmed. Try signing in before retrying." },
      { status: 503 }
    );
  }
}
