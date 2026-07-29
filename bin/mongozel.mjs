#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";

const packageRoot = fileURLToPath(new URL("..", import.meta.url));

const HELP = `mongozel — MongoDB client for the web

Usage:
  mongozel [options]

Options:
  -p, --port <port>        Port to listen on (default: 3000)
      --host <host>        Host to bind (default: all interfaces)
      --password <secret>  Protect the instance behind a login page
                           (same as the MONGOZEL_PASSWORD env variable)
  -h, --help               Show this help
  -v, --version            Print the version

Examples:
  mongozel --port 8080
  mongozel --password change-me
  MONGOZEL_PASSWORD=change-me mongozel
`;

let flags;

try {
  flags = parseArgs({
    options: {
      port: { type: "string", short: "p" },
      host: { type: "string" },
      password: { type: "string" },
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
    },
  }).values;
} catch (error) {
  console.error(error.message);
  console.error("\nRun `mongozel --help` for usage.");
  process.exit(1);
}

if (flags.help) {
  console.log(HELP);
  process.exit(0);
}

if (flags.version) {
  const manifest = JSON.parse(
    readFileSync(resolve(packageRoot, "package.json"), "utf8"),
  );

  console.log(manifest.version);
  process.exit(0);
}

// Nitro's node-server entry reads its listen address from the environment.
if (flags.port) {
  process.env.NITRO_PORT = flags.port;
  process.env.PORT = flags.port;
}

if (flags.host) {
  process.env.NITRO_HOST = flags.host;
  process.env.HOST = flags.host;
}

if (flags.password) process.env.MONGOZEL_PASSWORD = flags.password;

if (!process.env.MONGOZEL_PASSWORD?.trim()) {
  console.warn(
    "[mongozel] No password configured — anyone who can reach this server " +
      "can use it to connect to any MongoDB it can reach. Set one with " +
      "--password or MONGOZEL_PASSWORD.",
  );
}

const serverEntry = resolve(packageRoot, ".output/server/index.mjs");

await import(pathToFileURL(serverEntry).href);
