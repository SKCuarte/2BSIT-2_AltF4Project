import { getSupabaseClient } from "@/lib/supabase";

export type GoogleAuthIntent = "sign_in" | "register";

export async function startGoogleAuth(intent: GoogleAuthIntent) {
  const redirectTo = new URL("/auth/callback", window.location.origin);
  redirectTo.searchParams.set("intent", intent);

  const { error } = await getSupabaseClient().auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: redirectTo.toString() },
  });

  if (error) throw error;
}
