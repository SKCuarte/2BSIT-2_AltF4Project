
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createPendingManualRegistration } from "@/lib/manual-registration.mjs";
import { REGISTRATION_CLAIM_COOKIE } from "@/lib/registration-claim.mjs";
import { REGISTRATION_PENDING_MESSAGE } from "@/lib/registration-messages.mjs";
import { findActiveRoleId } from "@/lib/role-lookup.mjs";

function parseRegistration(value: unknown) {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    !("firstName" in value) ||
    !("lastName" in value) ||
    !("email" in value) ||
    typeof value.firstName !== "string" ||
    typeof value.lastName !== "string" ||
    typeof value.email !== "string"
  ) {
    return null;
  }

  const firstName = value.firstName.trim();
  const lastName = value.lastName.trim();
  const email = value.email.trim().toLowerCase();
  const hasControlCharacters = /[\u0000-\u001f\u007f]/;

  if (
    !firstName ||
    firstName.length > 80 ||
    hasControlCharacters.test(firstName) ||
    !lastName ||
    lastName.length > 80 ||
    hasControlCharacters.test(lastName) ||
    email.length > 254 ||
    !/^[a-z0-9._%+-]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,}$/.test(email)
  ) {
    return null;
  }

  return { firstName, lastName, email };
}

export async function POST(request: Request) {
  let body: unknown;

  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid registration request." },
      { status: 400 }
    );
  }

  const input = parseRegistration(body);

  if (!input) {
    return NextResponse.json(
      { error: "Enter a valid first name, last name, and email address." },
      { status: 400 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.error("Supabase server configuration is missing.");

    return NextResponse.json(
      { error: "Registration service is not configured." },
      { status: 503 }
    );
  }

  const admin = createClient(supabaseUrl, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  const result = await createPendingManualRegistration(input, {
    findUserRoleId: () => findActiveRoleId(admin, "User"),

    findProfileByEmail: async (email: string) => {
      const { data, error } = await admin
        .from("app_user")
        .select("auth_user_id")
        .eq("email", email)
        .maybeSingle();

      return { profile: data, error };
    },

    createAuthUser: async (
      email: string,
      metadata: { first_name: string; last_name: string }
    ) => {
      const { data, error } = await admin.auth.admin.createUser({
        email,
        email_confirm: false,
        user_metadata: metadata,
      });
      return { user: data.user, error };
    },

    updateAuthUser: async (
      id: string,
      attributes: { app_metadata: Record<string, boolean> }
    ) => {
      const { data, error } =
        await admin.auth.admin.updateUserById(id, attributes);

      return { user: data.user, error };
    },

    insertProfile: async (profile: {
      auth_user_id: string;
      first_name: string;
      last_name: string;
      email: string;
      role_id: string | number;
      approval_status: "Pending";
      is_blocked: boolean;
    }) => {
      const { data, error } = await admin
        .from("app_user")
        .insert(profile)
        .select("auth_user_id, approval_status")
        .single();

      return { profile: data, error };
    },

    deleteAuthUser: async (id: string) => {
      const { error } = await admin.auth.admin.deleteUser(id);

      return { error };
    },

    logError: (event: string, details: unknown) =>
      console.error(event, details),
  });

  const created =
    result.status === 201 &&
    "authUserId" in result.body &&
    typeof result.body.authUserId === "string";
  const existing =
    result.status === 409 &&
    "alreadyExists" in result &&
    result.alreadyExists === true;
  if (!created && !existing) {
    return NextResponse.json(result.body, {
      status: result.status,
    });
  }

  const response = NextResponse.json(
    {
      message: REGISTRATION_PENDING_MESSAGE,
    },
    { status: 202, headers: { "Cache-Control": "no-store" } }
  );

  response.cookies.set(REGISTRATION_CLAIM_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });

  return response;
}
