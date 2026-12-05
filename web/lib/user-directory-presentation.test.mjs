import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";

const require = createRequire(import.meta.url);

function renderDirectory(users, modal = null) {
  const filename = fileURLToPath(new URL("../components/user-management.tsx", import.meta.url));
  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
    fileName: filename,
  }).outputText;
  const state = {
    0: users,
    1: users.length,
    7: false,
    10: modal,
    11: modal?.user.firstName ?? "",
    12: modal?.user.lastName ?? "",
    13: modal?.user.role ?? "User",
  };
  let hookIndex = 0;
  const imports = {
    react: {
      useEffect() {},
      useState(initial) {
        const index = hookIndex++;
        if (!(index in state)) state[index] = initial;
        return [
          state[index],
          (value) => {
            state[index] = typeof value === "function" ? value(state[index]) : value;
          },
        ];
      },
    },
    "@/components/admin-user-provisioning-form": { AdminUserProvisioningForm: () => null },
    "@/components/rights-management": { RightsManagement: () => null },
  };
  const loaded = { exports: {} };
  new Function("require", "module", "exports", js)(
    (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
    loaded,
    loaded.exports
  );
  return renderToStaticMarkup(loaded.exports.UserManagement({
    actorRole: "Superadmin",
  }));
}

const user = {
  id: "1",
  firstName: "Ada",
  lastName: "User",
  email: "ada@example.invalid",
  role: "User",
  status: "Rejected",
  createdAt: null,
};

test("directory presents Rejected as Disapproved without changing the filter value", () => {
  const html = renderDirectory([user]);
  assert.match(html, /class="um-status um-status-rejected">Disapproved<\/span>/);
  assert.match(html, /<option value="Rejected">Disapproved<\/option>/);
  assert.doesNotMatch(html, />Rejected</);
});

test("edit dialog presents Rejected as Disapproved", () => {
  const html = renderDirectory([user], { type: "edit", user });
  assert.match(html, /id="um-edit-status"[^>]*value="Disapproved"/);
});

test("directory keeps the other displayed statuses unchanged", () => {
  const statuses = ["Active", "Blocked", "Inactive", "Pending"];
  const html = renderDirectory(statuses.map((status, index) => ({
    ...user,
    id: String(index + 1),
    email: `${status.toLowerCase()}@example.invalid`,
    status,
  })));
  for (const status of statuses) {
    assert.match(html, new RegExp(`>${status}<`));
  }
});
