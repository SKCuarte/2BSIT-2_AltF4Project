import { SetPasswordForm } from "@/components/set-password-form";

export default function SetPasswordPage() {
  return (
    <main className="registration-page">
      <section className="registration-card" aria-labelledby="set-password-title">
        <h1 id="set-password-title">Set your password</h1>
        <SetPasswordForm />
      </section>
    </main>
  );
}
