import type { PoolClient } from "pg";
import type { Pool } from "./pool.ts";
import { fail, ok, type Result } from "../shared/result.ts";

/**
 * Runs `fn` in a transaction on one connection: commits if it resolves, rolls
 * back if it throws. Pass `fn`'s client to queries, not the pool.
 */
export async function withTransaction<T>(
  pool: Pool,
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("begin");
    const result = await fn(client);
    await client.query("commit");
    return result;
  } catch (error) {
    await client.query("rollback").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/** Whether `error` is Postgres rejecting a duplicate on the named unique constraint or index. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "23505" &&
    "constraint" in error &&
    error.constraint === constraint
  );
}

/**
 * Runs `fn` inside a transaction's savepoint. If Postgres rejects a duplicate on
 * `constraint`, rolls back to the savepoint, so the transaction can carry on, and
 * fails with `duplicate`. Any other error is thrown.
 */
export async function unlessDuplicate<T>(
  client: PoolClient,
  constraint: string,
  fn: () => Promise<T>,
): Promise<Result<T, "duplicate">> {
  await client.query("savepoint unless_duplicate");
  try {
    return ok(await fn());
  } catch (error) {
    if (!isUniqueViolation(error, constraint)) throw error;
    await client.query("rollback to savepoint unless_duplicate");
    return fail("duplicate");
  }
}
