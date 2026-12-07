"use client";

import { useRouter } from "next/navigation";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { PasswordVisibilityToggle } from "@/components/password-visibility-toggle";

export function SetPasswordForm() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [message, setMessage] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [linkState, setLinkState] = useState<
    { status: "loading" } | { status: "ready" } | { status: "error"; message: string }
  >({ status: "loading" });
  const setupToken = useRef<string | null>(null);
  const tokenCaptured = useRef(false);

  useEffect(() => {
    if (tokenCaptured.current) return;
    tokenCaptured.current = true;

    const tokens = new URLSearchParams(window.location.hash.slice(1))
      .getAll("setup_token");
    if (tokens.length > 0) {
      window.history.replaceState(
        window.history.state,
        "",
        `${window.location.pathname}${window.location.search}`
      );
    }
    setupToken.current = tokens.length === 1 && tokens[0] ? tokens[0] : null;
    void fetch("/api/auth/set-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "validate", setupToken: setupToken.current ?? "" }),
    }).then(async (response) => {
      const result: unknown = await response.json().catch(() => null);
      if (setupToken.current && response.ok && typeof result === "object" && result !== null &&
          "valid" in result && result.valid === true) {
        setLinkState({ status: "ready" });
      } else {
        setLinkState({
          status: "error",
          message: !setupToken.current
            ? "Use the valid password setup link sent in your approval email."
            : typeof result === "object" && result !== null &&
            "error" in result && typeof result.error === "string"
            ? result.error
            : "This password setup link could not be verified. Contact the administrator.",
        });
      }
    }).catch(() => {
      setLinkState({
        status: "error",
        message: "Password setup is unavailable. Please try again later.",
      });
    });
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");

    if (linkState.status !== "ready" || !setupToken.current) {
      setMessage("Use the valid password setup link sent in your approval email.");
      return;
    }

    if (password !== confirmPassword) {
      setMessage("The passwords do not match.");
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await fetch("/api/auth/set-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          password,
          setupToken: setupToken.current,
        }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setMessage(result?.error ?? "Password setup could not be completed.");
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setupToken.current = null;
      router.replace(
        typeof result?.redirect === "string" &&
          result.redirect.startsWith("/login")
          ? result.redirect
          : "/login?notice=password_set"
      );
      router.refresh();
    } catch {
      setMessage("Password setup service is unavailable. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  if (linkState.status === "loading") {
    return <p role="status">Verifying your password setup link...</p>;
  }
  if (linkState.status === "error") {
    return <p className="msg" role="alert">{linkState.message}</p>;
  }

  return (
    <form className="auth-form" onSubmit={handleSubmit}>
      <label htmlFor="new-password">New password</label>
      <div className="password-input-wrapper">
        <input
          id="new-password"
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
          inputId="new-password"
          visible={showPassword}
          onToggle={() => setShowPassword(!showPassword)}
          disabled={isSubmitting}
        />
      </div>

      <label htmlFor="confirm-password">Confirm new password</label>
      <div className="password-input-wrapper">
        <input
          id="confirm-password"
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
          inputId="confirm-password"
          visible={showConfirmPassword}
          onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
          disabled={isSubmitting}
        />
      </div>

      <button className="pri full" type="submit" disabled={isSubmitting}>
        {isSubmitting ? "Updating password..." : "Set password"}
      </button>

      <p className="msg" role="status" aria-live="polite">
        {message}
      </p>
    </form>
  );
}
