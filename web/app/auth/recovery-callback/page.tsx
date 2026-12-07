"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { hasRecoveryClaim } from "@/lib/password-recovery.mjs";
import { getSupabaseClient } from "@/lib/supabase";
import { LandingPage } from "@/components/landing-page";

type CallbackState =
  | { status: "loading"; message: string }
  | { status: "error"; message: string };

export default function PasswordRecoveryCallbackPage() {
  const callbackPromise = useRef<Promise<CallbackState> | null>(null);
  const [callbackState, setCallbackState] = useState<CallbackState>({
    status: "loading",
    message: "Verifying your reset link...",
  });

  useEffect(() => {
    let active = true;

    async function verifyRecoveryLink(): Promise<CallbackState> {
      try {
        const supabase = getSupabaseClient();
        const params = new URLSearchParams(window.location.search);
        const fragment = new URLSearchParams(
          window.location.hash.startsWith("#")
            ? window.location.hash.slice(1)
            : window.location.hash
        );
        const providerError =
          params.get("error_description") ??
          params.get("error") ??
          params.get("error_code") ??
          fragment.get("error_description") ??
          fragment.get("error") ??
          fragment.get("error_code");

        if (providerError) {
          throw new Error(
            "This password reset link is invalid or has expired. Request a new link."
          );
        }

        const codes = params.getAll("code");
        if (
          codes.length !== 1 ||
          !codes[0] ||
          params.has("token_hash") ||
          fragment.has("token_hash") ||
          fragment.has("access_token") ||
          fragment.has("refresh_token")
        ) {
          throw new Error(
            "Password reset verification data is missing. Request a new reset link."
          );
        }

        const { data, error } = await supabase.auth.exchangeCodeForSession(codes[0])
          .finally(() => {
            window.history.replaceState(window.history.state, "", window.location.pathname);
          });
        if (error || !data.session) {
          throw new Error(
            "This password reset link is invalid or has expired. Request a new link."
          );
        }

        const claims = await supabase.auth.getClaims(data.session.access_token);
        if (claims.error || !hasRecoveryClaim(claims.data?.claims)) {
          await supabase.auth.signOut({ scope: "local" });
          throw new Error(
            "This password reset link is invalid or has expired. Request a new link."
          );
        }

        window.location.replace("/reset-password");
        return { status: "loading", message: "Reset link verified. Redirecting..." };
      } catch {
        return {
          status: "error",
          message: "This password reset link is invalid or has expired. Request a new link.",
        };
      }
    }

    callbackPromise.current ??= verifyRecoveryLink();
    void callbackPromise.current.then((result) => {
      if (active) setCallbackState(result);
    });

    return () => {
      active = false;
    };
  }, []);

  return (
    <LandingPage
      lockedLabelledBy="recovery-callback-title"
      lockedContent={
        <section
          className="registration-card"
          aria-live="polite"
        >
          <h1 id="recovery-callback-title">
            {callbackState.status === "error"
              ? "Password reset could not be verified"
              : "Verifying your reset link"}
          </h1>
          <p className={callbackState.status === "error" ? "msg" : "oauth-status"}>
            {callbackState.message}
          </p>
          {callbackState.status === "error" && (
            <Link className="callback-link" href="/forgot-password">
              Request another reset link
            </Link>
          )}
        </section>
      }
    />
  );
}
