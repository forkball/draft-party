import { afterAll, afterEach, beforeAll, beforeEach, describe, inject } from "vitest";
import { createPool, type Pool } from "../db/pool.ts";
import { createDatabase, databaseName, dropDatabase } from "./databases.ts";

/** The server tests create databases on. Unset means the database tests are skipped. */
export const databaseUrl = process.env.DATABASE_URL;

/** `describe`, skipped when DATABASE_URL is unset. */
export const describeWithDatabase = databaseUrl ? describe : describe.skip;

export interface TestDatabase {
  /** The database's URL, for building an app with its own pool. */
  readonly url: string;
  /** A pool connected to it. */
  readonly pool: Pool;
}

/**
 * Gives the calling `describe` block its own migrated database, created before
 * its tests and dropped after them. Pass `{ migrated: false }` for an empty one,
 * and `{ perTest: true }` for a new one for each test, for tests that change rows
 * the others read and can't put them back.
 */
export function useTestDatabase({ migrated = true, perTest = false } = {}): TestDatabase {
  let url: string | undefined;
  let pool: Pool | undefined;

  (perTest ? beforeEach : beforeAll)(async () => {
    if (!databaseUrl) throw new Error("useTestDatabase needs DATABASE_URL");
    const template = migrated ? inject("templateDatabase") : undefined;
    if (migrated && !template) throw new Error("the template database wasn't created");
    url = await createDatabase(databaseUrl, template ?? undefined);
    pool = createPool(url);
  });

  (perTest ? afterEach : afterAll)(async () => {
    await pool?.end();
    if (databaseUrl && url) await dropDatabase(databaseUrl, databaseName(url));
    pool = undefined;
    url = undefined;
  });

  return {
    get url() {
      if (!url) throw new Error("the test database is only available inside tests");
      return url;
    },
    get pool() {
      if (!pool) throw new Error("the test database is only available inside tests");
      return pool;
    },
  };
}

/**
 * Runs `body` while every `on` to `table` fails, as if the database had gone down mid-write,
 * then lets writes through again.
 */
export async function withFailingWrites<T>(
  pool: Pool,
  { table, on }: { table: string; on: "insert" | "update" },
  body: () => Promise<T>,
): Promise<T> {
  await pool.query(`
    create function fail_writes() returns trigger language plpgsql as
      $$ begin raise exception 'the database is down'; end $$;
    create trigger fail_writes before ${on} on ${table}
      for each row execute function fail_writes();`);
  try {
    return await body();
  } finally {
    await pool.query(`drop trigger fail_writes on ${table}; drop function fail_writes();`);
  }
}
