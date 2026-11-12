import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { defineProject } from "vitest/config";

// Database tests use DATABASE_URL from the environment (CI) or the root .env
// (local). They create and drop their own databases on that server, so pointing
// it at the local development database is safe. Never point it at production.
const envFile = new URL("../../.env", import.meta.url);
if (!process.env.DATABASE_URL && existsSync(envFile)) {
  const { DATABASE_URL } = parseEnv(readFileSync(envFile, "utf8"));
  if (DATABASE_URL) process.env.DATABASE_URL = DATABASE_URL;
}

export default defineProject({
  test: {
    name: "server",
    globalSetup: ["src/test/global-setup.ts"],
  },
});
