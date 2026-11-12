import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { runner } from "node-pg-migrate";
import pg from "pg";

export const MIGRATIONS_DIR = fileURLToPath(new URL("../../db/migrations", import.meta.url));

/** `url` with its database name replaced. */
export function withDatabase(url: string, database: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${database}`;
  return parsed.toString();
}

/** Runs a statement on the server's maintenance connection (the database `url` names). */
async function admin(url: string, sql: string): Promise<void> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(sql);
  } finally {
    await client.end();
  }
}

/**
 * Creates a database with a random name on the server `url` points at, optionally
 * as a copy of `template`. Returns its URL.
 */
export async function createDatabase(url: string, template?: string): Promise<string> {
  const name = `dp_test_${randomBytes(6).toString("hex")}`;
  const from = template ? ` template ${pg.escapeIdentifier(template)}` : "";
  // Copying a template fails while anything else is connected to it, and parallel
  // test files can briefly overlap, so retry a few times.
  for (let attempt = 1; ; attempt++) {
    try {
      await admin(url, `create database ${pg.escapeIdentifier(name)}${from}`);
      return withDatabase(url, name);
    } catch (error) {
      if (attempt >= 10 || !/being accessed by other users/.test(String(error))) throw error;
      await new Promise((resolve) => setTimeout(resolve, 100 * attempt));
    }
  }
}

export async function dropDatabase(url: string, name: string): Promise<void> {
  await admin(url, `drop database if exists ${pg.escapeIdentifier(name)} with (force)`);
}

export function databaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

/** Applies migrations to the database at `url`, like `pnpm db:migrate` (or reverts `count`). */
export async function migrate(
  url: string,
  direction: "up" | "down" = "up",
  count?: number,
): Promise<void> {
  await runner({
    databaseUrl: url,
    dir: MIGRATIONS_DIR,
    direction,
    count,
    migrationsTable: "pgmigrations",
    advisoryLockMode: "wait",
    log: () => {},
  });
}
