import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Aliases mirror Nuxt's: keep in sync with the generated .nuxt/tsconfig
// paths if they ever change.
export default defineConfig({
  resolve: {
    alias: {
      "#shared": fileURLToPath(new URL("./shared", import.meta.url)),
      "~~": fileURLToPath(new URL(".", import.meta.url)),
      "~": fileURLToPath(new URL("./app", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["tests/unit/**/*.test.ts"],
  },
});
