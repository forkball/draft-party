import type { PoolClient } from "pg";
import { beforeAll, expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { unlessDuplicate, withTransaction } from "./transaction.ts";

describeWithDatabase("unlessDuplicate", () => {
  const db = useTestDatabase({ migrated: false });

  beforeAll(async () => {
    await db.pool.query("create table things (name text constraint things_name_key unique)");
  });

  const insert = (client: PoolClient, name: string) =>
    unlessDuplicate(client, "things_name_key", () =>
      client.query("insert into things (name) values ($1)", [name]),
    );

  test("fails on a duplicate, and the transaction carries on", async () => {
    const outcomes = await withTransaction(db.pool, async (client) => {
      const first = await insert(client, "a");
      const second = await insert(client, "a");
      const third = await insert(client, "b");
      return [first.ok, second.ok, third.ok];
    });
    expect(outcomes).toEqual([true, false, true]);
    const { rows } = await db.pool.query<{ name: string }>("select name from things order by name");
    expect(rows.map((row) => row.name)).toEqual(["a", "b"]);
  });

  test("throws any other error", async () => {
    await expect(
      withTransaction(db.pool, (client) =>
        unlessDuplicate(client, "things_name_key", () => client.query("select 1/0")),
      ),
    ).rejects.toThrow(/division by zero/);
  });

  test("throws a duplicate on another constraint", async () => {
    await expect(
      withTransaction(db.pool, async (client) => {
        await client.query("insert into things (name) values ('c')");
        return unlessDuplicate(client, "some_other_key", () =>
          client.query("insert into things (name) values ('c')"),
        );
      }),
    ).rejects.toThrow(/duplicate key/);
  });
});
