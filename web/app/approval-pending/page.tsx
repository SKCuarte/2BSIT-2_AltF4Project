import { redirect } from "next/navigation";

// Legacy URL kept only so old links land on the inline pending confirmation.
export default function ApprovalPendingPage() {
  redirect("/register");
}
