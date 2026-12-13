import { globSync } from "node:fs";
import { defineConfig } from "vitest/config";

// Workspace mode: every app and package with its own vitest.config.ts becomes a
// project, and `pnpm test` at the root runs them all. Vitest rejects an empty
// project list, so until the first one exists we pass none.
const projects = globSync([
  "apps/*/vitest.config.ts",
  "packages/*/vitest.config.ts",
  "scripts/vitest.config.ts",
]);

export default defineConfig({
  test: {
    projects: projects.length > 0 ? projects : undefined,
    // Lets `pnpm test` pass before any app or package has tests.
    passWithNoTests: true,
  },
});
