"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { startGoogleAuth } from "@/lib/google-auth";
import {
  GOOGLE_PENDING_PARAM,
  GOOGLE_PENDING_VALUE,
  REGISTRATION_PENDING_MESSAGE,
  REGISTRATION_ROLE_NOTE,
} from "@/lib/registration-messages.mjs";
import { GoogleBrandMark } from "@/components/google-brand-mark";

export function RegistrationForm({ embedded = false, onSignIn }: {
  embedded?: boolean;
  onSignIn?: () => void;
}) {
  const router = useRouter();
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<
    "error" | "success" | "neutral" | "info"
  >("error");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleStarting, setIsGoogleStarting] = useState(false);
  const [requestSubmitted, setRequestSubmitted] = useState(false);

  const checkApprovalStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/auth/approval-status", {
        cache: "no-store",
      });
      const result: unknown = await response.json().catch(() => null);

      if (response.status === 401 || response.status === 404) return;

      if (!response.ok) {
        const error =
          typeof result === "object" &&
          result !== null &&
          "error" in result &&
          typeof result.error === "string"
            ? result.error
            : "Unable to check approval status. Please try again.";
        setMessage(
          requestSubmitted
            ? `Registration was received, but approval status could not be checked: ${error}`
            : error
        );
        setMessageType(requestSubmitted ? "neutral" : "error");
        return;
      }

      if (
        typeof result !== "object" ||
        result === null ||
        !("status" in result) ||
        (result.status !== "pending" && result.status !== "approved") ||
        !("needsPassword" in result) ||
        typeof result.needsPassword !== "boolean"
      ) {
        setMessage(
          "Registration was received, but approval status could not be read. Please try again."
        );
        setMessageType("neutral");
        return;
      }

      setRequestSubmitted(true);
      if (result.status === "approved") {
        setMessage(
          result.needsPassword
            ? "Your account is approved. Use the password setup link sent in your approval email."
            : "Your account is approved. You can sign in."
        );
        setMessageType("success");
        return;
      }
      setMessage(
        REGISTRATION_PENDING_MESSAGE
      );
      setMessageType("info");
    } catch {
      setMessage(
        requestSubmitted
          ? "Registration was received, but approval status could not be checked. Please try again."
          : "Unable to check approval status. Please try again."
      );
      setMessageType(requestSubmitted ? "neutral" : "error");
    }
  }, [requestSubmitted]);

  async function handleGoogleRegistration() {
    if (isSubmitting || isGoogleStarting || requestSubmitted) return;
    setMessage("");
    setMessageType("error");
    setIsGoogleStarting(true);

    try {
      await startGoogleAuth("register");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Google registration could not be started. Please try again."
      );
    } finally {
      setIsGoogleStarting(false);
    }
  }

  useEffect(() => {
    const initialCheck = window.setTimeout(() => {
      void checkApprovalStatus();
    }, 0);
    return () => window.clearTimeout(initialCheck);
  }, [checkApprovalStatus]);

  useEffect(() => {
    // The Google callback returns here after creating a new Pending registration.
    if (new URLSearchParams(window.location?.search).get(GOOGLE_PENDING_PARAM) !== GOOGLE_PENDING_VALUE) return;
    const timer = window.setTimeout(() => {
      setRequestSubmitted(true);
      setMessage(REGISTRATION_PENDING_MESSAGE);
      setMessageType("info");
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!requestSubmitted) return;
    const timer = window.setInterval(() => {
      void checkApprovalStatus();
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [checkApprovalStatus, requestSubmitted]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting || isGoogleStarting || requestSubmitted) return;
    setMessage("");
    setMessageType("error");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ firstName, lastName, email }),
      });
      const result = await response.json().catch(() => null);

      if (!response.ok) {
        setMessage(
          result?.error ??
            "Registration could not be completed. Please try again later."
        );
        return;
      }

      setRequestSubmitted(true);
      setMessage(REGISTRATION_PENDING_MESSAGE);
      setMessageType("info");
      router.refresh();
    } catch {
      setMessage("Registration service is unavailable. Please try again later.");
      setMessageType("error");
    } finally {
      setIsSubmitting(false);
    }
  }

  const Wrapper = embedded ? "div" : "main";

  return (
    <Wrapper className={embedded ? "home-auth-registration" : "registration-page"}>
      {!embedded && <Link className="logo" href="/register" aria-label="Hope, Inc.">
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
          <circle cx="16" cy="16" r="16" className="mk-bg" />
          <path d="M6 22a10 10 0 0 1 20 0z" className="mk-sun" />
          <rect
            x="6"
            y="23.5"
            width="20"
            height="2.5"
            rx="1.25"
            className="mk-line"
          />
        </svg>
        <span>Hope, Inc.</span>
      </Link>}

      <section
        className="registration-card"
        aria-labelledby="registration-title"
      >
        <h1 id="registration-title">Create your account</h1>
        <p className="sub">Register to get started with Hope, Inc. ERP.</p>

        <form onSubmit={handleSubmit}>
          <p className="approval-note">
            {REGISTRATION_ROLE_NOTE}
          </p>

          <label htmlFor="first-name">First Name</label>
          <input
            id="first-name"
            name="firstName"
            type="text"
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
            required
            maxLength={80}
            disabled={isSubmitting || isGoogleStarting || requestSubmitted}
          />

          <label htmlFor="last-name">Last Name</label>
          <input
            id="last-name"
            name="lastName"
            type="text"
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
            required
            maxLength={80}
            disabled={isSubmitting || isGoogleStarting || requestSubmitted}
          />

          <label htmlFor="email">Email address</label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="Email address"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            maxLength={254}
            pattern="^[A-Za-z0-9._%+\-]+@[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9\-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$"
            title="Enter a valid email address."
            disabled={isSubmitting || isGoogleStarting || requestSubmitted}
          />

          <button
            className="pri full"
            type="submit"
            disabled={isSubmitting || isGoogleStarting || requestSubmitted}
          >
            {isSubmitting
              ? "Submitting..."
              : requestSubmitted
                ? "Registration submitted"
                : "Submit registration"}
          </button>

          <div className="oauth-divider" aria-hidden="true">or</div>
          <button
            aria-label="Continue with Google"
            className="google-sign-in"
            disabled={isSubmitting || isGoogleStarting || requestSubmitted}
            onClick={() => void handleGoogleRegistration()}
            type="button"
          >
            <GoogleBrandMark />
            {isGoogleStarting ? "Connecting to Google..." : "Continue with Google"}
          </button>

          {messageType === "info" ? (
            <div className="msg info" role="status" aria-live="polite">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
                <circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M12 11v6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                <circle cx="12" cy="7.5" r="1.25" fill="currentColor" />
              </svg>
              <span>{message}</span>
            </div>
          ) : (
            <p className={`msg ${messageType}`} role="status" aria-live="polite">
              {message}
            </p>
          )}
          <p className="auth-alternate">
            Already have an account?{" "}
            {onSignIn
              ? <button className="auth-alternate-link" type="button" onClick={onSignIn}>Sign in</button>
              : <Link href="/login">Sign in</Link>}
          </p>
        </form>
      </section>
    </Wrapper>
  );
}
