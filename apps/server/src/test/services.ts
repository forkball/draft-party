import { loadConfig } from "../config.ts";
import { createServices, type ServiceOptions, type Services } from "../services.ts";

export const TEST_GUEST_TOKEN_SECRET = "test-secret-that-is-at-least-32-characters";

/** A database URL nothing listens on, for tests that don't touch the database. */
export const UNREACHABLE_DATABASE_URL = "postgres://nobody@127.0.0.1:1/nothing";

/** The environment the tests run with: quiet logs, a test secret, the given database. */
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

/** The services as the tests run them. `env` overrides individual variables. Close them after. */
export function createTestServices(
  databaseUrl: string,
  env: NodeJS.ProcessEnv = {},
  options: ServiceOptions = {},
): Services {
  // Tests never reach the real Deezer or MusicBrainz: one that needs them passes a fake.
  const deezerFetch = () => Promise.reject(new Error("no Deezer in tests"));
  const lookUpYears = () => Promise.reject(new Error("no Deezer in tests"));
  return createServices(loadConfig(testEnv(databaseUrl, env)), {
    deezerFetch,
    lookUpYears,
    ...options,
  });
}
