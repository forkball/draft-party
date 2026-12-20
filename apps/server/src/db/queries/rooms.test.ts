import { randomUUID } from "node:crypto";
import { expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { findRoomByCode, insertRoom } from "./rooms.queries.ts";

describeWithDatabase("rooms queries", () => {
  const db = useTestDatabase();

  test("InsertRoom and FindRoomByCode round-trip a room", async () => {
    const owner_player_id = randomUUID();
    const [inserted] = await insertRoom.run(
      { code: "H9WCZD", owner_player_id, settings: { budget: 30 } },
      db.pool,
    );
    expect(inserted).toMatchObject({
      code: "H9WCZD",
      owner_player_id,
      status: "lobby",
      settings: { budget: 30 },
    });
    expect(inserted!.created_at).toBeInstanceOf(Date);

    expect(await findRoomByCode.run({ code: "H9WCZD" }, db.pool)).toEqual([
      {
        ...inserted,
        started_at: null,
        draft_completed_at: null,
        voting_opens_at: null,
        voting_closes_at: null,
        voting_closed_at: null,
        voting_ended_at: null,
        ballot_format: null,
      },
    ]);
  });

  test("FindRoomByCode returns nothing for an unknown code", async () => {
    expect(await findRoomByCode.run({ code: "Q3VNJ8" }, db.pool)).toEqual([]);
  });
});
