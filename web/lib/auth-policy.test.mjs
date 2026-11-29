import assert from "node:assert/strict";
import test from "node:test";
import {
  getAuthenticatedRedirect,
  getProfileAccessIssue,
  MUST_CHANGE_PASSWORD_KEY,
} from "./auth-policy.mjs";

const approvedProfile = {
  is_blocked: false,
  approval_status: "Approved",
  status: "Active",
};

test("classifies blocked and approval-gated profiles", () => {
  assert.equal(
    getProfileAccessIssue({ ...approvedProfile, is_blocked: true }),
    "blocked"
  );
  assert.equal(
    getProfileAccessIssue({ ...approvedProfile, approval_status: "Pending" }),
    "pending"
  );
  assert.equal(
    getProfileAccessIssue({ ...approvedProfile, approval_status: "Rejected" }),
    "rejected"
  );
  assert.equal(
    getProfileAccessIssue({ ...approvedProfile, approval_status: "rejected" }),
    "rejected"
  );
  assert.equal(
    getProfileAccessIssue({ ...approvedProfile, approval_status: " approved " }),
    null
  );
  assert.equal(getProfileAccessIssue(null), "profile_missing");
  assert.equal(getProfileAccessIssue(approvedProfile), null);
  assert.equal(getProfileAccessIssue({ ...approvedProfile, status: "Inactive" }), "inactive");
  assert.equal(getProfileAccessIssue({ ...approvedProfile, status: undefined }), "inactive");
});

test("requires a temporary-password user to set a new password before dashboard access", () => {
  const metadata = { [MUST_CHANGE_PASSWORD_KEY]: true };
  assert.deepEqual(
    getAuthenticatedRedirect("/dashboard", approvedProfile, metadata),
    { redirect: "/set-password" }
  );
  assert.deepEqual(
    getAuthenticatedRedirect("/set-password", approvedProfile, metadata),
    { allow: true }
  );
});

test("denies inactive, blocked, pending, and rejected profiles from the dashboard", () => {
  assert.deepEqual(
    getAuthenticatedRedirect(
      "/dashboard",
      { ...approvedProfile, status: "Inactive" },
      {}
    ),
    { redirect: "/login?error=inactive" }
  );
  assert.deepEqual(
    getAuthenticatedRedirect(
      "/dashboard",
      { ...approvedProfile, is_blocked: true },
      {}
    ),
    { redirect: "/login?error=blocked" }
  );
  assert.deepEqual(
    getAuthenticatedRedirect(
      "/dashboard",
      { ...approvedProfile, approval_status: "Pending" },
      {}
    ),
    { redirect: "/register" }
  );
  assert.deepEqual(
    getAuthenticatedRedirect(
      "/dashboard",
      { ...approvedProfile, approval_status: "Rejected" },
      {}
    ),
    { redirect: "/login?error=rejected" }
  );
});
