import { buildApp } from "../app.ts";
import { loadConfig } from "../config.ts";

/** Builds the app as the tests run it: quiet logs, and the given database. */
export function buildTestApp(databaseUrl: string) {
  return buildApp(loadConfig({ NODE_ENV: "test", LOG_LEVEL: "silent", DATABASE_URL: databaseUrl }));
}

/** A database URL nothing listens on. */
export const UNREACHABLE_DATABASE_URL = "postgres://nobody@127.0.0.1:1/nothing";
