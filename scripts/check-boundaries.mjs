// The wire schemas are server-side: client-reachable code may import their
// *types* only. A value-import of zod or a schema module anywhere the client
// bundle can reach — app/, or the auto-imported shared/ outside shared/api —
// would ship the validation layer to the browser. Fail the check instead of
// trusting review to catch it.
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join, relative } from "node:path";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));

const scanRoots = ["app", "shared"].map((root) => join(projectRoot, root));

// The schemas' own home — the one place value-imports of zod belong.
const excludedDirectories = new Set([join(projectRoot, "shared", "api")]);

// zod plus its subpaths (zod/v4, zod/mini), and any path into api/schemas —
// including relative intra-shared forms like "../api/schemas/documents".
const RESTRICTED_SPECIFIER = String.raw`(?:zod(?:\/[^"']*)?|[^"']*api\/schemas[^"']*)`;

const VALUE_IMPORT_PATTERNS = [
  // import ... from "x" and export ... from "x", minus the type-only forms.
  new RegExp(
    String.raw`(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']${RESTRICTED_SPECIFIER}["']`,
  ),
  // Side-effect import "x" — never tree-shaken.
  new RegExp(String.raw`(?:^|\n)\s*import\s+["']${RESTRICTED_SPECIFIER}["']`),
  // Dynamic import("x") and require("x").
  new RegExp(
    String.raw`(?:import|require)\s*\(\s*["']${RESTRICTED_SPECIFIER}["']\s*\)`,
  ),
];

const offenders = [];

function scanDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!excludedDirectories.has(path)) scanDirectory(path);
      continue;
    }

    if (!/\.(ts|vue|mjs|js)$/.test(entry.name)) continue;

    const source = readFileSync(path, "utf8");

    if (VALUE_IMPORT_PATTERNS.some((pattern) => pattern.test(source))) {
      offenders.push(relative(projectRoot, path));
    }
  }
}

for (const root of scanRoots) scanDirectory(root);

if (offenders.length > 0) {
  console.error(
    "Boundary violation — client-reachable files value-import zod or the api schemas (types only are allowed):",
  );

  for (const offender of offenders) console.error(`  ${offender}`);

  process.exit(1);
}

console.log(
  "Boundaries OK: no zod or schema value-imports under app/ or shared/ (outside shared/api).",
);
