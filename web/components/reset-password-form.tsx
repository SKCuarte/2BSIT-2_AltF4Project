
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { PasswordVisibilityToggle } from "@/components/password-visibility-toggle";
import {
  getPasswordValidationError,
  hasRecoveryClaim,
  PASSWORD_RECOVERY_STORAGE_KEY,
} from "@/lib/password-recovery.mjs";
import { getSupabaseClient } from "@/lib/supabase";

type RecoveryStatus = "checking" | "ready" | "invalid";

export function ResetPasswordForm() {
  const router = useRouter();
  const [recoveryStatus, setRecoveryStatus] =
    useState<RecoveryStatus>("checking");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifyRecoverySession() {
      try {
        const supabase = getSupabaseClient();
        const { data, error } = await supabase.auth.getSession();
        const claims = data.session
          ? await supabase.auth.getClaims(data.session.access_token)
          : null;

        if (active) {
          setRecoveryStatus(
            !error && claims && !claims.error && hasRecoveryClaim(claims.data?.claims)
              ? "ready"
              : "invalid"
          );
        }
      } catch {
        if (active) setRecoveryStatus("invalid");
      }
    }

    void verifyRecoverySession();
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    const validationError = getPasswordValidationError(
      password,
      confirmPassword
    );
    if (validationError) {
      setMessage(validationError);
      return;
    }
    if (recoveryStatus !== "ready") {
      setMessage("Open a valid password reset link before setting a new password.");
      return;
    }

    setIsSubmitting(true);
    try {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session) {
        setRecoveryStatus("invalid");
        return;
      }
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${data.session.access_token}`,
        },
        body: JSON.stringify({ password }),
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          setRecoveryStatus("invalid");
          return;
        }
        setMessage(response.status >= 500
          ? "The update could not be confirmed. Try signing in before retrying."
          : "Unable to update your password. Check the password and try again.");
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setRecoveryStatus("invalid");
      try {
        window.sessionStorage.removeItem(PASSWORD_RECOVERY_STORAGE_KEY);
      } catch {
        console.error("Could not clear obsolete recovery state.");
      }
      const result = await response.json().catch(() => null);
      let signOutFailed = false;
      try {
        const { error: signOutError } = await supabase.auth.signOut({
          scope: "local",
        });
        signOutFailed = !!signOutError;
      } catch {
        signOutFailed = true;
      }
      if (signOutFailed && result?.sessionClosed !== true) {
        setMessage(
          "Your password was changed, but the recovery session could not be closed. Sign out and sign in again."
        );
        return;
      }

      router.replace("/login?notice=password_reset");
      router.refresh();
    } catch {
      setMessage("The update could not be confirmed. Try signing in before retrying.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (recoveryStatus === "checking") {
    return <p className="oauth-status">Verifying your reset link...</p>;
  }

  if (recoveryStatus === "invalid") {
    return (
      <>
        <p className="msg" role="alert">
          {message || "This password reset link is invalid or has expired. Request a new link to continue."}
        </p>
        <p className="auth-alternate">
          <Link href="/forgot-password">Request another reset link</Link>
        </p>
      </>
    );
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="reset-new-password">New password</label>
      <div className="password-input-wrapper">
        <input
          id="reset-new-password"
          name="newPassword"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          minLength={8}
          maxLength={128}
          disabled={isSubmitting}
        />
        <PasswordVisibilityToggle
          inputId="reset-new-password"
          visible={showPassword}
          onToggle={() => setShowPassword(!showPassword)}
          disabled={isSubmitting}
        />
      </div>

      <label htmlFor="reset-confirm-password">Confirm new password</label>
      <div className="password-input-wrapper">
        <input
          id="reset-confirm-password"
          name="confirmPassword"
          type={showConfirmPassword ? "text" : "password"}
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(event) => setConfirmPassword(event.target.value)}
          required
          minLength={8}
          maxLength={128}
          disabled={isSubmitting}
        />
        <PasswordVisibilityToggle
          inputId="reset-confirm-password"
          visible={showConfirmPassword}
          onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
          disabled={isSubmitting}
        />
      </div>

      <button className="pri full" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Updating password..." : "Update password"}
      </button>

      <p className="msg" role="alert" aria-live="polite">
        {message}
      </p>
    </form>
  );
}
