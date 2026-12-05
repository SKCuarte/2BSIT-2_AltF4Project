import Link from "next/link";
import { LandingPage } from "@/components/landing-page";
import { ResetPasswordForm } from "@/components/reset-password-form";

export default function ResetPasswordPage() {
  return (
    <LandingPage
      lockedLabelledBy="reset-password-title"
      lockedContent={
        <>
          <Link
            href="/login"
            className="home-auth-close"
            aria-label="Close reset password"
          >
            ×
          </Link>
          <section
            className="registration-card"
            aria-labelledby="reset-password-title"
          >
            <h1 id="reset-password-title">Choose a new password</h1>
            <p className="sub">Enter and confirm your new password below.</p>
            <ResetPasswordForm />
          </section>
        </>
      }
    />
  );
}
