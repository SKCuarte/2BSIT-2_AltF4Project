"use client";

import { useEffect } from "react";
import { hasExpiredRecoveryLinkError } from "@/lib/password-recovery.mjs";

export function RecoveryCallbackRedirect() {
  useEffect(() => {
    const search = window.location.search;
    const hash = window.location.hash;
    const callbackUrl = new URL(
      "/auth/recovery-callback",
      window.location.origin
    );

    if (hasExpiredRecoveryLinkError(search, hash)) {
      callbackUrl.searchParams.set("error_code", "otp_expired");
      window.location.replace(`${callbackUrl.pathname}${callbackUrl.search}`);
      return;
    }

    const codes = new URLSearchParams(search).getAll("code");
    if (codes.length === 1 && codes[0]) {
      callbackUrl.searchParams.set("code", codes[0]);
      window.location.replace(`${callbackUrl.pathname}${callbackUrl.search}`);
    }
  }, []);

  return null;
}
