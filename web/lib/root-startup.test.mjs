import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { NextRequest, NextResponse } from "next/server.js";
import * as authPolicy from "./auth-policy.mjs";
import * as dashboardPolicy from "./dashboard-policy.mjs";
import { createDevRequestHandler } from "../scripts/dev-server.mjs";

const require = createRequire(import.meta.url);
const startupId = "startup-one";

function harness({
  signedIn = true,
  profile,
  metadata = {},
  refresh = false,
  mode = "development",
} = {}) {
  const calls = [];
  const user = signedIn ? { id: "user", app_metadata: metadata } : null;

  const account = profile === undefined
    ? {
        status: "Active",
        approval_status: "Approved",
        is_blocked: false,
      }
    : profile;

  const imports = {
    "next/server": { NextRequest, NextResponse },

    "@supabase/ssr": {
      createServerClient: (_url, _key, options) => ({
        auth: {
          getUser: async () => {
            calls.push("getUser");

            if (refresh) {
              options.cookies.setAll([
                {
                  name: "sb-session",
                  value: "refreshed",
                  options: { path: "/" },
                },
              ]);
            }

            return { data: { user }, error: null };
          },

          signOut: async () => {
            calls.push("signOut");
          },
        },
      }),
    },

    "@/lib/auth-policy.mjs": authPolicy,
    "@/lib/dashboard-policy.mjs": dashboardPolicy,

    "@/lib/role-lookup.mjs": {
      findAppUserStatusColumn: async () => ({
        statusColumn: "status",
        error: null,
      }),
    },

    "@/lib/dashboard-access.mjs": {
      loadDashboardAccess: async () => ({ status: "forbidden" }),
    },

    "@/lib/supabase-admin": {
      getSupabaseServerConfig: () => ({
        url: "http://localhost",
        anonKey: "test",
      }),

      createSupabaseAdminClient: () => ({
        from() {
          calls.push("profile");

          return {
            select() {
              return this;
            },

            eq() {
              return this;
            },

            async maybeSingle() {
              return { data: account, error: null };
            },
          };
        },
      }),
    },
  };

  const filename = fileURLToPath(
    new URL("../proxy.ts", import.meta.url)
  );

  const js = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
    fileName: filename,
  }).outputText;

  const loaded = { exports: {} };

  new Function("require", "module", "exports", "process", js)(
    (name) =>
      Object.hasOwn(imports, name)
        ? imports[name]
        : require(name),
    loaded,
    loaded.exports,
    { env: { NODE_ENV: mode } }
  );

  return { proxy: loaded.exports.proxy, calls };
}

function request(
  path = "/",
  {
    marker,
    id = startupId,
    prefetch = false,
    method = "GET",
  } = {}
) {
  const cookies = ["sb-session=existing"];

  if (marker) {
    cookies.push(`hope-dev-startup=${marker}`);
  }

  return new NextRequest(`http://localhost${path}`, {
    method,
    headers: {
      cookie: cookies.join("; "),
      "x-hope-dev-startup": id,
      "x-hope-dev-prefetch": prefetch ? "1" : "0",
    },
  });
}

test("startup marker is browser-wide, changes on restart, and never modifies the auth session", async () => {
  const { proxy, calls } = harness();

  const first = await proxy(request());

  assert.equal(first.headers.get("x-middleware-next"), "1");
  assert.equal(first.headers.get("cache-control"), "no-store");

  const marker = first.cookies.get("hope-dev-startup");

  assert.equal(marker.value, startupId);
  assert.equal(marker.httpOnly, true);
  assert.equal(marker.sameSite, "lax");
  assert.equal(marker.path, "/");
  assert.equal(marker.secure, false);
  assert.equal(marker.maxAge, 31536000);
  assert.equal(first.cookies.get("sb-session"), undefined);
  assert.deepEqual(calls, []);

  for (const label of ["same tab", "another tab"]) {
    const later = await proxy(
      request("/", { marker: startupId })
    );

    assert.equal(later.status, 307, label);
    assert.equal(
      new URL(later.headers.get("location")).pathname,
      "/dashboard",
      label
    );
  }

  const restarted = await proxy(
    request("/", {
      marker: startupId,
      id: "startup-two",
    })
  );

  assert.equal(restarted.headers.get("x-middleware-next"), "1");
  assert.equal(
    restarted.cookies.get("hope-dev-startup").value,
    "startup-two"
  );
  assert.equal(restarted.cookies.get("sb-session"), undefined);
  assert.deepEqual(calls, [
    "getUser",
    "profile",
    "getUser",
    "profile",
  ]);
});

test("prefetch and concurrent first visits do not consume a later navigation", async () => {
  const { proxy, calls } = harness();

  const prefetch = await proxy(
    request("/", { prefetch: true })
  );

  assert.equal(prefetch.headers.get("x-middleware-next"), "1");
  assert.equal(prefetch.cookies.get("hope-dev-startup"), undefined);

  const head = await proxy(
    request("/", { method: "HEAD" })
  );

  assert.equal(head.headers.get("x-middleware-next"), "1");
  assert.equal(head.cookies.get("hope-dev-startup"), undefined);

  const visits = await Promise.all([
    proxy(request()),
    proxy(request()),
  ]);

  for (const visit of visits) {
    assert.equal(visit.headers.get("x-middleware-next"), "1");
    assert.equal(
      visit.cookies.get("hope-dev-startup").value,
      startupId
    );
  }

  assert.deepEqual(calls, []);
});

test("later visits retain session refresh, account policy and protected-route checks", async () => {
  const cases = [
    [{ signedIn: false }, null],
    [
      {
        profile: {
          status: "Active",
          approval_status: "Pending",
          is_blocked: false,
        },
      },
      "/register",
    ],
    [
      {
        profile: {
          status: "Active",
          approval_status: "Approved",
          is_blocked: true,
        },
      },
      "/login?error=blocked",
    ],
    [
      { metadata: { must_change_password: true } },
      "/login?error=setup_required",
    ],
  ];

  for (const [options, expected] of cases) {
    const { proxy, calls } = harness(options);

    const first = await proxy(request());

    assert.equal(first.headers.get("x-middleware-next"), "1");
    assert.deepEqual(calls, []);

    const response = await proxy(
      request("/", { marker: startupId })
    );

    if (expected) {
      assert.equal(
        new URL(response.headers.get("location")).pathname +
          new URL(response.headers.get("location")).search,
        expected
      );
    } else {
      assert.equal(response.headers.get("x-middleware-next"), "1");
    }
  }

  const refreshed = await harness({ refresh: true })
    .proxy(request("/", { marker: startupId }));

  assert.equal(
    refreshed.cookies.get("sb-session").value,
    "refreshed"
  );

  assert.equal(
    new URL(refreshed.headers.get("location")).pathname,
    "/dashboard"
  );

  const protectedResponse = await harness({ signedIn: false })
    .proxy(request("/dashboard"));

  assert.equal(
    new URL(protectedResponse.headers.get("location")).pathname,
    "/login"
  );
});

test("production ignores a supplied development header", async () => {
  const { proxy, calls } = harness({
    mode: "production",
  });

  const response = await proxy(request());

  assert.equal(
    new URL(response.headers.get("location")).pathname,
    "/dashboard"
  );

  assert.equal(
    response.cookies.get("hope-dev-startup"),
    undefined
  );

  assert.deepEqual(calls, [
    "getUser",
    "profile",
  ]);
});

test("development entry point replaces incoming headers and keeps one identifier per start", () => {
  const seen = [];

  const handle = (req) => {
    seen.push({ ...req.headers });
  };

  const firstServer = createDevRequestHandler(handle);

  firstServer(
    {
      headers: {
        "x-hope-dev-startup": "spoofed",
        purpose: "prefetch",
      },
    },
    {}
  );

  firstServer(
    {
      headers: {
        "next-router-prefetch": "1",
      },
    },
    {}
  );

  firstServer({ headers: {} }, {});

  const restartedServer = createDevRequestHandler(handle);

  restartedServer({ headers: {} }, {});

  assert.notEqual(
    seen[0]["x-hope-dev-startup"],
    "spoofed"
  );

  assert.equal(
    seen[0]["x-hope-dev-startup"],
    seen[1]["x-hope-dev-startup"]
  );

  assert.equal(
    seen[1]["x-hope-dev-startup"],
    seen[2]["x-hope-dev-startup"]
  );

  assert.notEqual(
    seen[2]["x-hope-dev-startup"],
    seen[3]["x-hope-dev-startup"]
  );

  assert.deepEqual(
    seen.map((headers) => headers["x-hope-dev-prefetch"]),
    ["1", "1", "0", "0"]
  );
});
