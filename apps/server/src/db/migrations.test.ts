import { readdirSync } from "node:fs";
import { expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { migrate, MIGRATIONS_DIR } from "../test/databases.ts";

const TABLES = [
  "abstentions",
  "accounts",
  "artist_edits",
  "artist_suggestions",
  "artists",
  "ballots",
  "catalog_imports",
  "lineup_picks",
  "password_reset_tokens",
  "pgmigrations",
  "room_artists",
  "room_events",
  "room_players",
  "room_state",
  "rooms",
];

const migrationCount = readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith(".sql")).length;

describeWithDatabase("migrations", () => {
  // An empty database for each test: plain postgres:17, where Supabase's anon and
  // authenticated roles don't exist.
  const db = useTestDatabase({ migrated: false, perTest: true });

  async function tables(): Promise<string[]> {
    const { rows } = await db.pool.query<{ name: string }>(
      "select tablename as name from pg_tables where schemaname = 'public' order by 1",
    );
    return rows.map((row) => row.name);
  }

  async function appliedCount(): Promise<number> {
    const { rows } = await db.pool.query<{ count: number }>(
      "select count(*) as count from pgmigrations",
    );
    return rows[0]!.count;
  }

  test("two migrators running at once apply each migration exactly once", async () => {
    await Promise.all([migrate(db.url), migrate(db.url)]);
    expect(await tables()).toEqual(TABLES);
    expect(await appliedCount()).toBe(migrationCount);
  });

  test("RLS is enabled on every table", async () => {
    await migrate(db.url);
    const { rows } = await db.pool.query<{ name: string; rls: boolean }>(
      `select relname as name, relrowsecurity as rls
       from pg_class
       where relnamespace = 'public'::regnamespace and relkind = 'r'
       order by 1`,
    );
    expect(rows).toEqual(TABLES.map((name) => ({ name, rls: true })));
  });

  test("migrating down reverts only the last migration", async () => {
    await migrate(db.url);
    await migrate(db.url, "down", 1);
    expect(await appliedCount()).toBe(migrationCount - 1);
    // Only the initial migration exists so far, so every table but pgmigrations goes.
    if (migrationCount === 1) expect(await tables()).toEqual(["pgmigrations"]);

    await migrate(db.url);
    expect(await tables()).toEqual(TABLES);
  });
});
