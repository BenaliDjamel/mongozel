// Assembles the publishable npm package in dist-npm/. The repo root stays
// private: what ships is the built .output plus the CLI, with dependencies
// taken from Nitro's traced manifest (.output/server/package.json) so a
// global install pulls only the runtime dependencies, not the build
// toolchain. npm pack always strips node_modules — even inside .output — so
// shipping those dependencies as regular ones is what makes the install work.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const projectRoot = fileURLToPath(new URL("..", import.meta.url));
const outputDirectory = join(projectRoot, ".output");
const packageDirectory = join(projectRoot, "dist-npm");

if (!existsSync(join(outputDirectory, "server", "index.mjs"))) {
  console.error("No build found — run `npm run build` first.");
  process.exit(1);
}

const rootManifest = JSON.parse(
  readFileSync(join(projectRoot, "package.json"), "utf8"),
);

const nitroManifest = JSON.parse(
  readFileSync(join(outputDirectory, "server", "package.json"), "utf8"),
);

rmSync(packageDirectory, { recursive: true, force: true });
mkdirSync(packageDirectory);

cpSync(outputDirectory, join(packageDirectory, ".output"), {
  recursive: true,
  // npm pack would drop it anyway; not copying keeps the tarball step honest.
  filter: (source) => !source.includes(join("server", "node_modules")),
});

cpSync(join(projectRoot, "bin"), join(packageDirectory, "bin"), {
  recursive: true,
});

for (const file of ["README.md", "LICENSE"]) {
  if (existsSync(join(projectRoot, file))) {
    cpSync(join(projectRoot, file), join(packageDirectory, file));
  }
}

const manifest = {
  name: "mongozel",
  version: rootManifest.version,
  description: "MongoDB client for the web — query your data from the browser.",
  license: "MIT",
  type: "module",
  bin: { mongozel: "./bin/mongozel.mjs" },
  files: [".output", "bin"],
  // Looser than the root manifest's engines on purpose: the root range is the
  // dev floor set by the Nuxt build toolchain, while this package is standalone
  // Nitro output whose true floor is the mongodb driver's >=20.19.0.
  engines: { node: ">=20.19.0" },
  repository: { type: "git", url: "git+https://github.com/BenaliDjamel/mongozel.git" },
  keywords: ["mongodb", "gui", "client", "admin", "database", "self-hosted"],
  dependencies: nitroManifest.dependencies,
};

writeFileSync(
  join(packageDirectory, "package.json"),
  `${JSON.stringify(manifest, null, 2)}\n`,
);

console.log(
  `dist-npm ready: mongozel@${manifest.version} with ${Object.keys(manifest.dependencies).length} runtime dependencies.`,
);
