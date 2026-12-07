"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";
import {
  GOOGLE_PENDING_PARAM,
  GOOGLE_PENDING_VALUE,
  REGISTRATION_PENDING_MESSAGE,
} from "@/lib/registration-messages.mjs";

type CompletionState =
  | { status: "loading"; message: string }
  | { status: "success"; message: string; warning?: string }
  | { status: "error"; message: string };

export default function AuthCallbackPage() {
  const router = useRouter();
  const callbackPromise = useRef<Promise<CompletionState> | null>(null);
  const [completion, setCompletion] = useState<CompletionState>({
    status: "loading",
    message: "Completing Google authentication...",
  });

  useEffect(() => {
    let active = true;

    async function completeRegistration(): Promise<CompletionState> {
      try {
        const supabase = getSupabaseClient();
        const params = new URLSearchParams(window.location.search);
        const providerError =
          params.get("error_description") ??
          params.get("error") ??
          params.get("error_code");

        if (providerError) {
          throw new Error("Google authorization was cancelled or failed.");
        }

        const code = params.get("code");
        if (!code) {
          throw new Error("The Google authorization code is missing.");
        }

        const { data, error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) {
          throw new Error(error.message);
        }
        if (!data.session) {
          throw new Error("Google authorization did not return a session.");
        }

        const intent = params.get("intent") === "register" ? "register" : "sign_in";
        const response = await fetch("/api/register/google", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${data.session.access_token}`,
          },
          body: JSON.stringify({ intent }),
        });
        const result = await response.json().catch(() => null);

        if (!response.ok) {
          throw new Error(
            result?.error ?? "Could not finish creating your account."
          );
        }

        let warning: string | undefined;
        if (result?.approvalStatus !== "Approved") {
          try {
            const { error: signOutError } = await supabase.auth.signOut({
              scope: "local",
            });
            if (signOutError) throw signOutError;
          } catch (error) {
            console.error("Google session sign-out failed:", {
              code: error instanceof Error ? error.name : "sign_out_failed",
            });
            warning =
              "The Google session could not be closed. Pending and disapproved accounts remain blocked from protected pages.";
          }
        }

        if (intent === "sign_in" && result?.approvalStatus === "Approved") {
          router.replace("/dashboard");
          return {
            status: "loading",
            message: "Google sign-in complete. Redirecting...",
          };
        }

        if (
          intent === "register" &&
          result?.created &&
          result?.approvalStatus === "Pending"
        ) {
          router.replace(
            `/register?${GOOGLE_PENDING_PARAM}=${GOOGLE_PENDING_VALUE}`
          );
          return {
            status: "loading",
            message: REGISTRATION_PENDING_MESSAGE,
            ...(warning ? { warning } : {}),
          };
        }

        return {
          status: "success",
          message: result?.approvalStatus === "Pending"
            ? "Your account is pending approval."
            : result?.approvalStatus === "Rejected"
              ? "Your account was not approved. Contact the administrator for help."
              : result?.created
                ? "Google registration is complete. Your account is approved."
                : "Google sign-in is complete.",
          ...(warning ? { warning } : {}),
        };
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : "";

        return {
          status: "error",
          message: errorMessage.toLowerCase().includes("code verifier")
            ? "Google sign-in could not be verified. Start again from the same browser where you opened registration; do not switch between the VS Code preview and Edge/Chrome or clear browser data during sign-in."
            : errorMessage ||
              "Google registration could not be completed.",
        };
      }
    }

    callbackPromise.current ??= completeRegistration();
    void callbackPromise.current.then((result) => {
      if (active) setCompletion(result);
    });

    return () => {
      active = false;
    };
  }, [router]);

  return (
    <main className="registration-page">
      <section
        className="registration-card"
        aria-labelledby="callback-title"
        aria-live="polite"
      >
        <h1 id="callback-title">
          {completion.status === "success"
            ? "Registration complete"
            : completion.status === "error"
              ? "Registration could not be completed"
              : "Connecting your Google account"}
        </h1>
        <p className={completion.status === "error" ? "msg" : "oauth-status"}>
          {completion.message}
        </p>
        {completion.status === "success" && completion.warning && (
          <p className="msg" role="alert">{completion.warning}</p>
        )}
        {completion.status !== "loading" && (
          <Link className="callback-link" href="/" prefetch={false}>
            Return to registration
          </Link>
        )}
      </section>
    </main>
  );
}
