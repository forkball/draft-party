import pg from "pg";

// Postgres sends int8 (bigint, bigserial, count(*)) and numeric as strings, because
// they can exceed JavaScript's safe integer range. Ours never do, so parse them as numbers.
pg.types.setTypeParser(pg.types.builtins.INT8, Number);
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number);

export type Pool = pg.Pool;

/**
 * Creates the connection pool. The app creates one and closes it on shutdown.
 * In production, `databaseUrl` is Supabase's direct connection or session-mode
 * pooler: transaction mode breaks session state such as `select … for update`
 * across statements.
 */
export function createPool(databaseUrl: string): Pool {
  const pool = new pg.Pool({
    connectionString: databaseUrl,
    max: 10,
    // Fail fast when the database is unreachable, so /health answers within Fly's 5s timeout.
    connectionTimeoutMillis: 3_000,
  });
  // An idle client losing its connection emits "error" on the pool. Without a
  // listener that would crash the process; the next query reconnects instead.
  // The HTTP app adds a listener that logs it.
  pool.on("error", () => {});
  return pool;
}
