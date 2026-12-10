"use client";

import { useEffect } from "react";
import { hasExpiredRecoveryLinkError } from "@/lib/password-recovery.mjs";

export function RecoveryLinkErrorRedirect() {
  useEffect(() => {
    if (hasExpiredRecoveryLinkError(window.location.search, window.location.hash)) {
      window.location.replace("/auth/recovery-callback?error_code=otp_expired");
    }
  }, []);

  return null;
}
