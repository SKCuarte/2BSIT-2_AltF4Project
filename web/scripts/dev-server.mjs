import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import next from "next";

export function createDevRequestHandler(handle, startupId = randomUUID()) {
  return (request, response) => {
    request.headers["x-hope-dev-startup"] = startupId;
    const purpose = `${request.headers.purpose ?? ""} ${request.headers["sec-purpose"] ?? ""}`;
    request.headers["x-hope-dev-prefetch"] =
      request.headers["next-router-prefetch"] !== undefined ||
      /\bprefetch\b/i.test(purpose) ? "1" : "0";
    return handle(request, response);
  };
}

async function main() {
  if (process.env.NODE_ENV === "production") {
    throw new Error("The development server must not be used in production.");
  }

  const { values } = parseArgs({
    options: {
      port: { type: "string", short: "p" },
      hostname: { type: "string", short: "H" },
    },
  });
  const port = Number(values.port ?? process.env.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be an integer between 1 and 65535.");
  }

  const app = next({ dev: true, port, hostname: values.hostname });
  const handler = createDevRequestHandler(app.getRequestHandler());
  await app.prepare();
  const server = createServer(handler);
  server.listen(port, values.hostname, () => {
    console.log(`> Development server listening at http://localhost:${port}`);
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await main();
}
