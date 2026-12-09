import assert from "node:assert/strict";
import { test } from "node:test";
import {
  hrSubmodulePreferenceKey,
  readRememberedHRSubmodule,
  rememberHRSubmodule,
} from "./hr-submodule-navigation.mjs";
import { resolveHRSubmodule } from "./dashboard-policy.mjs";

function createStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      values.set(key, value);
    },
  };
}

test("HR preference keys are isolated by the authenticated user ID", () => {
  const storage = createStorage();
  assert.equal(
    hrSubmodulePreferenceKey("auth-user-1"),
    "hope:hr:last-submodule:auth-user-1"
  );
  assert.equal(rememberHRSubmodule(storage, "auth-user-1", "jobs"), true);
  assert.equal(rememberHRSubmodule(storage, "auth-user-2", "employees"), true);
  assert.equal(readRememberedHRSubmodule(storage, "auth-user-1"), "jobs");
  assert.equal(readRememberedHRSubmodule(storage, "auth-user-2"), "employees");
});

test("supported submodules can each be remembered and restored", () => {
  const storage = createStorage();
  for (const slug of ["employees", "jobs"]) {
    assert.equal(rememberHRSubmodule(storage, "auth-user", slug), true);
    const remembered = readRememberedHRSubmodule(storage, "auth-user");
    assert.equal(remembered, slug);
    assert.equal(resolveHRSubmodule(remembered, [slug]), slug);
  }
});

test("unknown stored slugs are ignored and cannot be saved", () => {
  const storage = createStorage();
  storage.setItem(hrSubmodulePreferenceKey("auth-user"), "unknown");

  assert.equal(readRememberedHRSubmodule(storage, "auth-user"), null);
  assert.equal(rememberHRSubmodule(storage, "auth-user", "hr"), false);
  assert.equal(rememberHRSubmodule(storage, "auth-user", "departments"), false);
  assert.equal(rememberHRSubmodule(storage, "auth-user", "job-history"), false);
  assert.equal(resolveHRSubmodule("unknown", ["employees", "jobs"]), "employees");
});

test("resolution defaults to Employees and falls back only to accessible submodules", () => {
  assert.equal(
    resolveHRSubmodule(null, ["employees", "jobs"]),
    "employees"
  );
  assert.equal(resolveHRSubmodule("jobs", ["employees", "jobs"]), "jobs");
  assert.equal(
    resolveHRSubmodule("departments", ["employees", "jobs"]),
    "employees"
  );
  assert.equal(
    resolveHRSubmodule("job-history", ["employees", "jobs"]),
    "employees"
  );
  assert.equal(resolveHRSubmodule("unknown", ["jobs"]), "jobs");
  assert.equal(resolveHRSubmodule(null, []), null);
});
