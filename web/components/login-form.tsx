"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { startGoogleAuth } from "@/lib/google-auth";
import { GoogleBrandMark } from "@/components/google-brand-mark";
import { PasswordVisibilityToggle } from "@/components/password-visibility-toggle";

const errorMessages: Record<string, string> = {
  blocked: "This account is blocked. Contact the administrator for help.",
  inactive: "This account is inactive. Contact the administrator for help.",
  pending: "Your account is pending approval.",
  rejected: "Your account was not approved. Contact the administrator for help.",
  profile_missing:
    "An application profile is not linked to this account. Contact the administrator.",
  configuration: "Sign-in is temporarily unavailable.",
  setup_required: "Use the password setup link sent in your approval email before signing in.",
};

const noticeMessages: Record<string, string> = {
  pending: "Password set. Your account is pending administrator approval.",
  password_set: "Password set successfully. Sign in with your new password.",
  password_reset: "Password reset successfully. Sign in with your new password.",
};

export function LoginForm({ onRegister, onForgotPassword }: {
  onRegister?: () => void;
  onForgotPassword?: () => void;
}) {
  const searchParams = useSearchParams();
  const initialError = errorMessages[searchParams.get("error") ?? ""];
  const initialNotice = noticeMessages[searchParams.get("notice") ?? ""];
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [message, setMessage] = useState(initialError ?? initialNotice ?? "");
  const [messageType, setMessageType] = useState<"error" | "success">(
    initialError ? "error" : "success"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleStarting, setIsGoogleStarting] = useState(false);

  async function handleGoogleSignIn() {
    if (isSubmitting || isGoogleStarting) return;
    setMessage("");
    setMessageType("error");
    setIsGoogleStarting(true);

    try {
      await startGoogleAuth("sign_in");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Google sign-in could not be started. Please try again."
      );
    } finally {
      setIsGoogleStarting(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isGoogleStarting) return;
    setMessage("");
    setMessageType("error");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const result = await response.json().catch(() => null);
        setMessage(result?.error ?? "Sign-in could not be completed.");
        return;
      }

      setPassword("");
      // Reload middleware with the session cookies set by the login response.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign("/dashboard");
    } catch {
      setMessage("Sign-in service is unavailable. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="login-email">Email address</label>
      <input
        id="login-email"
        name="email"
        type="email"
        autoComplete="username"
        value={email}
        onChange={(event) => setEmail(event.target.value)}
        required
        maxLength={254}
        disabled={isSubmitting || isGoogleStarting}
      />

      <label htmlFor="login-password">Password</label>
      <div className="password-input-wrapper">
        <input
          id="login-password"
          name="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
          maxLength={1024}
          disabled={isSubmitting || isGoogleStarting}
        />
        <PasswordVisibilityToggle
          inputId="login-password"
          visible={showPassword}
          onToggle={() => setShowPassword(!showPassword)}
          disabled={isSubmitting || isGoogleStarting}
        />
      </div>

      <p className="auth-alternate auth-forgot-password">
        {onForgotPassword
          ? <button className="auth-alternate-link" type="button" onClick={onForgotPassword}>Forgot Password?</button>
          : <Link href="/forgot-password">Forgot Password?</Link>}
      </p>

      <button className="pri full" type="submit" disabled={isSubmitting || isGoogleStarting}>
        {isSubmitting ? "Signing in..." : "Sign in"}
      </button>

      <div className="oauth-divider" aria-hidden="true">or</div>
      <button
        aria-label="Continue with Google"
        className="google-sign-in"
        disabled={isSubmitting || isGoogleStarting}
        onClick={() => void handleGoogleSignIn()}
        type="button"
      >
        <GoogleBrandMark />
        {isGoogleStarting ? "Connecting to Google..." : "Continue with Google"}
      </button>

      <p
        className={`msg${messageType === "success" ? " ok" : ""}`}
        role={messageType === "success" ? "status" : "alert"}
        aria-live={messageType === "success" ? "polite" : "assertive"}
      >
        {message}
      </p>
      <p className="auth-alternate">
        Need an account?{" "}
        {onRegister
          ? <button className="auth-alternate-link" type="button" onClick={onRegister}>Register</button>
          : <Link href="/register">Register</Link>}
      </p>
    </form>
  );
}
