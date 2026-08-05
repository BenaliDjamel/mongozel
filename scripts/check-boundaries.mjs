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
// Captured (group 1) so a failure can name the exact specifier it matched.
const RESTRICTED_SPECIFIER = String.raw`(zod(?:\/[^"']*)?|[^"']*api\/schemas[^"']*)`;

// The `d` flag records capture-group offsets — that is how each hit maps back
// to a line number in the scanned source.
const VALUE_IMPORT_PATTERNS = [
  // import ... from "x" and export ... from "x", minus the type-only forms.
  new RegExp(
    String.raw`(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^;]*?from\s+["']${RESTRICTED_SPECIFIER}["']`,
    "gd",
  ),
  // Side-effect import "x" — never tree-shaken.
  new RegExp(String.raw`(?:^|\n)\s*import\s+["']${RESTRICTED_SPECIFIER}["']`, "gd"),
  // Dynamic import("x") and require("x").
  new RegExp(
    String.raw`(?:import|require)\s*\(\s*["']${RESTRICTED_SPECIFIER}["']\s*\)`,
    "gd",
  ),
];

// shared/api/types.ts lives inside the excluded directory yet is the one
// module app/ imports from it (#shared/api/types). That is only safe while it
// holds nothing but types: a value re-export added there would tunnel zod past
// the scan above. Assert every import/export in it is type-only — the allowed
// constructs are `import type`, `export type`, and `export interface`.
const TYPE_ONLY_MODULE = join(projectRoot, "shared", "api", "types.ts");

const VALUE_STATEMENT_PATTERNS = [
  // Any import that is not `import type` — named, default, and side-effect
  // (`import "x"`) forms alike. Group 1 captures the statement for the report.
  /(?:^|\n)\s*(import\s+(?!type\b)[^\n;]*)/gd,
  // Any export that is neither `export type` nor `export interface` — const,
  // function, enum, default, `export { X }`, `export * from "x"`, ….
  /(?:^|\n)\s*(export\s+(?!type\b|interface\b)[^\n;]*)/gd,
];

const offenders = [];

function lineNumberAt(source, index) {
  return source.slice(0, index).split("\n").length;
}

function recordMatches(path, source, pattern, describeCapture) {
  for (const match of source.matchAll(pattern)) {
    const [captureStart] = match.indices[1];

    offenders.push({
      file: relative(projectRoot, path),
      line: lineNumberAt(source, captureStart),
      detail: describeCapture(match[1]),
    });
  }
}

function scanDirectory(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!excludedDirectories.has(path)) scanDirectory(path);
      continue;
    }

    if (!/\.(ts|vue|mjs|js)$/.test(entry.name)) continue;

    const source = readFileSync(path, "utf8");

    for (const pattern of VALUE_IMPORT_PATTERNS) {
      recordMatches(
        path,
        source,
        pattern,
        (specifier) => `value-imports "${specifier}"`,
      );
    }
  }
}

function assertTypeOnlyModule(path) {
  const source = readFileSync(path, "utf8");

  for (const pattern of VALUE_STATEMENT_PATTERNS) {
    recordMatches(
      path,
      source,
      pattern,
      (statement) => `value construct in the type-only contract module: ${statement.trim()}`,
    );
  }
}

for (const root of scanRoots) scanDirectory(root);

assertTypeOnlyModule(TYPE_ONLY_MODULE);

if (offenders.length > 0) {
  console.error(
    "Boundary violation — zod or the api schemas would reach the client bundle:",
  );

  for (const { file, line, detail } of offenders) {
    console.error(`  ${file}:${line} — ${detail}`);
  }

  console.error(
    "\nFix: keep contract imports type-only (`import type { ... }` / `export type`)," +
      "\nor move the value usage server-side (server/, or shared/api/schemas/).",
  );

  process.exit(1);
}

console.log(
  "Boundaries OK: no zod or schema value-imports under app/ or shared/ (outside shared/api), and shared/api/types.ts is type-only.",
);
