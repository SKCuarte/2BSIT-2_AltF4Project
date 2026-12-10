import type { ReactNode } from "react";
import { RecoveryLinkErrorRedirect } from "@/components/recovery-link-error-redirect";

export default function DashboardLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <>
      <RecoveryLinkErrorRedirect />
      {children}
    </>
  );
}
