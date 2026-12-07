import { LandingPage } from "@/components/landing-page";
import { SetPasswordForm } from "@/components/set-password-form";

export default function SetPasswordPage() {
  return (
    <LandingPage
      lockedLabelledBy="set-password-title"
      lockedContent={
        <section className="registration-card" aria-labelledby="set-password-title">
          <h1 id="set-password-title">Set your password</h1>
          <SetPasswordForm />
        </section>
      }
    />
  );
}
