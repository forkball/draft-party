import { randomUUID } from "node:crypto";
import { apply } from "@draft/game";
import { expect, test } from "vitest";
import { RoomEvents } from "../rooms/events.ts";
import { createRoomService, FIRST_DRAFT_VERSION } from "../rooms/service.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { createDraftStore, StaleVersionError } from "./store.ts";

const NOW = 1_800_000_000_000;

describeWithDatabase("createDraftStore", () => {
  const db = useTestDatabase();

  async function started() {
    const rooms = createRoomService({
      db: db.pool,
      events: new RoomEvents(),
      catalog: testCatalog(),
      clock: () => NOW,
    });
    const [ana, ben] = [randomUUID(), randomUUID()];
    const created = await rooms.createRoom(ana, "Ana");
    if (!created.ok) throw new Error(created.error);
    const { code } = created.value;
    await rooms.joinRoom(code, ben, "Ben");
    const result = await rooms.startDraft(code, ana);
    if (!result.ok) throw new Error(result.error);
    return result.value;
  }

  async function savedVersion(roomId: string) {
    const { rows } = await db.pool.query<{ version: number; events: number }>(
      `select s.version, (select count(*)::int from room_events e where e.room_id = s.room_id) as events
       from room_state s where s.room_id = $1`,
      [roomId],
    );
    return rows[0];
  }

  test("refuses a change made from a version that isn't the saved one, and saves none of it", async () => {
    const { roomId, state } = await started();
    const action = { type: "open", playerId: state.lot!.openerId, amount: 1 } as const;
    const result = apply(state, action, NOW);
    if (!result.ok) throw new Error(result.reason);
    const store = createDraftStore(db.pool);
    const change = { roomId, action, now: NOW, state: result.state, events: result.events };

    await expect(store.save({ ...change, version: FIRST_DRAFT_VERSION + 2 })).rejects.toThrow(
      StaleVersionError,
    );
    expect(await savedVersion(roomId)).toEqual({ version: 1, events: 1 });

    await store.save({ ...change, version: FIRST_DRAFT_VERSION + 1 });
    expect(await savedVersion(roomId)).toEqual({ version: 2, events: 2 });
    // The same version twice: the second writer is stale.
    await expect(store.save({ ...change, version: FIRST_DRAFT_VERSION + 1 })).rejects.toThrow(
      StaleVersionError,
    );
  });
});
