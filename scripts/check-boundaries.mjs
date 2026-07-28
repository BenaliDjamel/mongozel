// The wire schemas are server-side: the client bundle may import their
// *types* only. A value-import of zod or a schema module under app/ would
// ship the validation layer to the browser — fail the check instead of
// trusting review to catch it.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const appRoot = join(projectRoot, "app");

const VALUE_IMPORT_PATTERN =
  /(?:^|\n)\s*import\s+(?!type\b)[^;]*?from\s+["'](?:zod|[^"']*shared\/api\/schemas[^"']*)["']|import\s*\(\s*["'](?:zod|[^"']*shared\/api\/schemas[^"']*)["']\s*\)/;

const offenders = [];

function scanDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      scanDirectory(path);
      continue;
    }

    if (!/\.(ts|vue|mjs|js)$/.test(entry.name)) continue;

    if (VALUE_IMPORT_PATTERN.test(readFileSync(path, "utf8"))) {
      offenders.push(relative(projectRoot, path));
    }
  }
}

scanDirectory(appRoot);

if (offenders.length > 0) {
  console.error(
    "Boundary violation — app/ files value-import zod or shared/api/schemas (types only are allowed):",
  );

  for (const offender of offenders) console.error(`  ${offender}`);

  process.exit(1);
}

console.log("Boundaries OK: no zod or schema value-imports under app/.");
