"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode } from "react";
import { LoginForm } from "@/components/login-form";
import { RegistrationForm } from "@/components/registration-form";
import { ForgotPasswordForm } from "@/components/forgot-password-form";

export function LandingPage({ initialAuthMode, lockedContent, lockedLabelledBy }: {
  initialAuthMode?: "login" | "register" | "forgot";
  // Password pages show their own card; it cannot be dismissed into the bare landing page.
  lockedContent?: ReactNode;
  lockedLabelledBy?: string;
}) {
  const locked = lockedContent != null;
  const authMode = locked ? "locked" : initialAuthMode ?? null;
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (authMode && !dialog.open) dialog.showModal();
    if (!authMode && dialog.open) dialog.close();
  }, [authMode]);

  function closeAuth() {
    if (!locked && authMode) router.push("/");
  }

  return (
    <main className="home-page">
      <header className="home-header">
        <Link href="/" prefetch={false} className="home-brand">
          <span className="home-brand-mark">H</span>
          <span>Hope, Inc. ERP</span>
        </Link>

        <nav className="home-nav">
          <Link href="/login" prefetch={false} className="home-login">
            Sign in
          </Link>
          <Link href="/register" prefetch={false} className="home-register">
            Register
          </Link>
        </nav>
      </header>

      <section className="home-hero">
        <div className="home-hero-content">
          <p className="home-eyebrow">HOPE, INC. MANAGEMENT SYSTEM</p>

          <h1>
            Manage your work.
            <br />
            <span>Grow together.</span>
          </h1>

          <p className="home-description">
            Welcome to Hope, Inc. ERP, your centralized workspace
            for managing company operations, employees, products,
            customers, and sales.
          </p>

          <div className="home-actions">
            <Link href="/login" prefetch={false} className="home-primary">
              Sign in to your account
            </Link>

            <Link href="/register" prefetch={false} className="home-secondary">
              Create an account
            </Link>
          </div>
        </div>

        <div className="home-hero-card">
          <div className="home-card-mark">H</div>
          <p className="home-card-label">HOPE, INC.</p>
          <h2>One workspace.</h2>
          <h2>Connected operations.</h2>
          <p>
            A centralized system for your organization&apos;s daily
            management needs.
          </p>
        </div>
      </section>

      <footer className="home-footer">
        Â© 2026 Hope, Inc. All rights reserved.
      </footer>

      <dialog
        ref={dialogRef}
        className="home-auth-dialog"
        aria-labelledby={authMode === "locked"
          ? lockedLabelledBy
          : authMode === "register"
            ? "registration-title"
            : authMode === "forgot" ? "forgot-password-title" : "login-title"}
        onClose={closeAuth}
        onCancel={(event) => {
          event.preventDefault();
          closeAuth();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeAuth();
        }}
      >
        {authMode === "locked" ? lockedContent : authMode && <>
          <button
            type="button"
            className="home-auth-close"
            aria-label="Close"
            onClick={closeAuth}
          >
            ×
          </button>
          {authMode === "login" ? (
            <section className="registration-card" aria-labelledby="login-title">
              <h1 id="login-title">Sign in</h1>
              <p className="sub">Sign in to your Hope, Inc. ERP account.</p>
              <Suspense fallback={<p className="oauth-status">Loading sign-in...</p>}>
                <LoginForm
                  onRegister={() => router.push("/register")}
                  onForgotPassword={() => router.push("/forgot-password")}
                />
              </Suspense>
            </section>
          ) : authMode === "register" ? (
            <RegistrationForm embedded onSignIn={() => router.push("/login")} />
          ) : (
            <section className="registration-card" aria-labelledby="forgot-password-title">
              <h1 id="forgot-password-title">Reset your password</h1>
              <p className="sub">
                Enter your registered email address and we&apos;ll send a reset link
                if an account exists.
              </p>
              <ForgotPasswordForm onSignIn={() => router.push("/login")} />
            </section>
          )}
        </>}
      </dialog>
    </main>
  );
}
