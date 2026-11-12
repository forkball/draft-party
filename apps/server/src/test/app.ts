import { buildApp } from "../app.ts";
import { loadConfig } from "../config.ts";

export const TEST_GUEST_TOKEN_SECRET = "test-secret-that-is-at-least-32-characters";

/** The environment the tests build the app with: quiet logs, a test secret, the given database. */
export function testEnv(databaseUrl: string, env: NodeJS.ProcessEnv = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: "test",
    LOG_LEVEL: "silent",
    DATABASE_URL: databaseUrl,
    GUEST_TOKEN_SECRET: TEST_GUEST_TOKEN_SECRET,
    ALLOWED_ORIGINS: "http://localhost:5173",
    ...env,
  };
}

/** Builds the app as the tests run it. `env` overrides individual variables. */
export function buildTestApp(databaseUrl: string, env: NodeJS.ProcessEnv = {}) {
  return buildApp(loadConfig(testEnv(databaseUrl, env)));
}

/** A database URL nothing listens on, for tests that don't touch the database. */
export const UNREACHABLE_DATABASE_URL = "postgres://nobody@127.0.0.1:1/nothing";
