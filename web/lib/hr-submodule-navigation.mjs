import { HR_SUBMODULES } from "./dashboard-policy.mjs";

const supportedSlugs = new Set(
  HR_SUBMODULES.map((submodule) => submodule.slug)
);

export function hrSubmodulePreferenceKey(authUserId) {
  if (typeof authUserId !== "string" || authUserId.length === 0) return null;
  return `hope:hr:last-submodule:${authUserId}`;
}

export function readRememberedHRSubmodule(storage, authUserId) {
  const key = hrSubmodulePreferenceKey(authUserId);
  if (!key) return null;

  const slug = storage.getItem(key);
  return supportedSlugs.has(slug) ? slug : null;
}

export function rememberHRSubmodule(storage, authUserId, slug) {
  const key = hrSubmodulePreferenceKey(authUserId);
  if (!key || !supportedSlugs.has(slug)) return false;

  storage.setItem(key, slug);
  return true;
}
