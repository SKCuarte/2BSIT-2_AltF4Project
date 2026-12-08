"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  readRememberedHRSubmodule,
  rememberHRSubmodule,
} from "@/lib/hr-submodule-navigation.mjs";
import { resolveHRSubmodule } from "@/lib/dashboard-policy.mjs";

type HRSubmoduleSlug = "employees" | "jobs";

export function HRSubmoduleRedirect({
  authUserId,
  accessibleSubmodules,
}: {
  authUserId: string;
  accessibleSubmodules: HRSubmoduleSlug[];
}) {
  const router = useRouter();

  useEffect(() => {
    let rememberedSlug: string | null = null;
    try {
      rememberedSlug = readRememberedHRSubmodule(
        window.localStorage,
        authUserId
      );
    } catch (error) {
      console.error("Unable to read the saved HR submodule:", error);
    }

    const submodule = resolveHRSubmodule(
      rememberedSlug,
      accessibleSubmodules
    );
    if (!submodule) {
      router.replace("/no-access");
      return;
    }

    router.replace(`/dashboard/${submodule}`);
  }, [accessibleSubmodules, authUserId, router]);

  return <p role="status">Opening Human Resources…</p>;
}

export function HRSubmoduleVisitTracker({
  authUserId,
  slug,
}: {
  authUserId: string;
  slug: HRSubmoduleSlug;
}) {
  useEffect(() => {
    try {
      rememberHRSubmodule(window.localStorage, authUserId, slug);
    } catch (error) {
      console.error("Unable to save the last HR submodule:", error);
    }
  }, [authUserId, slug]);

  return null;
}
