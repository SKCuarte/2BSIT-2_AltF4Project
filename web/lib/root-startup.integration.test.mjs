import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");

async function unusedPort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const port = server.address().port;
  await new Promise((resolveClose, reject) => server.close((error) => error ? reject(error) : resolveClose()));
  return port;
}

async function start(fixture, port) {
  const child = spawn(process.execPath, ["--require", "./no-telemetry.cjs", "./scripts/dev-server.mjs", "--port", String(port), "--hostname", "127.0.0.1"], {
    cwd: fixture,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.testOutput = () => output;
  const ready = new Promise((resolveReady, reject) => {
    const timer = setTimeout(() => reject(new Error(`Development server did not start: ${output}`)), 90000);
    const collect = (chunk) => {
      output += chunk;
      if (output.includes("Development server listening")) {
        clearTimeout(timer);
        resolveReady();
      }
    };
    child.stdout.on("data", collect);
    child.stderr.on("data", collect);
    child.once("error", (error) => { clearTimeout(timer); reject(error); });
    child.once("exit", (code) => { clearTimeout(timer); reject(new Error(`Development server exited (${code}): ${output}`)); });
  });
  try {
    await ready;
    return child;
  } catch (error) {
    if (child.exitCode === null) child.kill();
    throw error;
  }
}

async function stop(child) {
  if (child && child.exitCode === null && child.signalCode === null) {
    const exited = once(child, "exit");
    child.kill();
    await exited;
  }
}

test("real Next development server passes the startup marker to Proxy across restarts", { timeout: 180000 }, async () => {
  const fixture = await mkdtemp(join(web, ".hope-root-startup-"));
  let child;
  try {
    await Promise.all(["app", "lib", "scripts"].map((directory) => mkdir(join(fixture, directory))));
    await Promise.all([
      copyFile(join(web, "scripts", "dev-server.mjs"), join(fixture, "scripts", "dev-server.mjs")),
      copyFile(join(web, "proxy.ts"), join(fixture, "proxy.ts")),
      copyFile(join(web, "lib", "auth-policy.mjs"), join(fixture, "lib", "auth-policy.mjs")),
      copyFile(join(web, "lib", "dashboard-policy.mjs"), join(fixture, "lib", "dashboard-policy.mjs")),
      copyFile(join(web, "lib", "role-lookup.mjs"), join(fixture, "lib", "role-lookup.mjs")),
      writeFile(join(fixture, "package.json"), JSON.stringify({ private: true, type: "module" })),
      writeFile(join(fixture, "next.config.mjs"), `export default { turbopack: { root: ${JSON.stringify(web)} } };`),
      writeFile(join(fixture, "tsconfig.json"), JSON.stringify({
        compilerOptions: { paths: { "@/*": ["./*"], "@supabase/ssr": ["./lib/fake-ssr.ts"] }, moduleResolution: "bundler", module: "esnext", jsx: "react-jsx" },
      })),
      writeFile(join(fixture, "no-telemetry.cjs"), `
        const id = require.resolve("next/dist/telemetry/storage");
        require.cache[id] = { id, filename: id, loaded: true, exports: {
          Telemetry: class { record() {} async flush() {} async flushDetached() {} }
        } };
      `),
      writeFile(join(fixture, "app", "layout.js"), "export default function Layout({ children }) { return <html><body>{children}</body></html> }"),
      writeFile(join(fixture, "app", "page.js"), "export default function Page() { return <h1>Public landing fixture</h1> }"),
      writeFile(join(fixture, "lib", "fake-ssr.ts"), `
        export function createServerClient(_url, _key, options) {
          return { auth: {
            getUser: async () => ({
              data: { user: options.cookies.getAll().some(cookie => cookie.name === "sb-session" && cookie.value === "valid") ? { id: "user", app_metadata: {} } : null },
              error: null
            }),
            signOut: async () => { throw new Error("Unexpected sign-out"); }
          } };
        }
      `),
      writeFile(join(fixture, "lib", "supabase-admin.ts"), `
        export function getSupabaseServerConfig() { return { url: "http://unused", anonKey: "test" }; }
        export function createSupabaseAdminClient() {
          return { from() { return { select() { return this }, eq() { return this }, limit() { return Promise.resolve({ error: null }) },
            async maybeSingle() { return { data: { status: "Active", approval_status: "Approved", is_blocked: false }, error: null } }
          } } };
        }
      `),
      writeFile(join(fixture, "lib", "dashboard-access.mjs"), "export async function loadDashboardAccess() { throw new Error('Unexpected access lookup'); }"),
    ]);

    const port = await unusedPort();
    const url = `http://127.0.0.1:${port}/`;
    const visit = (cookie, headers = {}) => fetch(url, {
      redirect: "manual", headers: { cookie, ...headers }, signal: AbortSignal.timeout(90000),
    });

    child = await start(fixture, port);
    const prefetch = await visit("sb-session=valid", { purpose: "prefetch" });
    assert.equal(prefetch.status, 200, child.testOutput());
    assert.equal(prefetch.headers.get("set-cookie"), null);
    const first = await visit("sb-session=valid", { "x-hope-dev-startup": "spoofed" });
    assert.equal(first.status, 200);
    assert.match(await first.text(), /Public landing fixture/);
    assert.doesNotMatch(first.headers.get("set-cookie"), /sb-session/);
    const marker = first.headers.get("set-cookie").match(/hope-dev-startup=([^;]+)/)[1];
    assert.notEqual(marker, "spoofed");
    const later = await visit(`sb-session=valid; hope-dev-startup=${marker}`);
    assert.equal(later.status, 307);
    assert.equal(new URL(later.headers.get("location"), url).pathname, "/dashboard");

    await stop(child);
    child = await start(fixture, port);
    const afterRestart = await visit(`sb-session=valid; hope-dev-startup=${marker}`);
    assert.equal(afterRestart.status, 200);
    assert.match(await afterRestart.text(), /Public landing fixture/);
    const nextMarker = afterRestart.headers.get("set-cookie").match(/hope-dev-startup=([^;]+)/)[1];
    assert.notEqual(nextMarker, marker);
    const nextTab = await visit(`sb-session=valid; hope-dev-startup=${nextMarker}`);
    assert.equal(nextTab.status, 307);
    assert.equal(new URL(nextTab.headers.get("location"), url).pathname, "/dashboard");
  } finally {
    await stop(child);
    await rm(fixture, { recursive: true, force: true });
  }
});
