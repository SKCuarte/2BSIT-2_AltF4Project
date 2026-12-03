import Link from "next/link";

export default function ApprovalPendingPage() {
  return (
    <main className="registration-page">
      <section className="registration-card" aria-labelledby="pending-title">
        <h1 id="pending-title">Registration submitted</h1>
        <p>
          If registration can proceed, check your email for a verification link.
          After verification, the account awaits Superadmin approval.
        </p>
        <p>
          If approved, you will receive an email with a one-time password setup link.
          Otherwise, contact the administrator.
        </p>
        <Link className="callback-link" href="/login">Return to sign in</Link>
      </section>
    </main>
  );
}
