import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { RoomEvents } from "./events.ts";
import { createRoomService, type RoomService } from "./service.ts";

describeWithDatabase("room service", () => {
  const db = useTestDatabase();
  let events: RoomEvents;
  let rooms: RoomService;
  let changed: string[];

  beforeAll(() => {
    events = new RoomEvents();
    events.on("roomChanged", (code) => changed.push(code));
    rooms = createRoomService({ db: db.pool, events });
  });
  beforeEach(() => {
    changed = [];
  });

  test("two concurrent joins for the last seat: exactly one gets it", async () => {
    const room = await rooms.createRoom(randomUUID(), "Ana");
    await rooms.joinRoom(room.code, randomUUID(), "Ben");
    await rooms.joinRoom(room.code, randomUUID(), "Cal");

    // Repeat, so a race that only loses sometimes still shows up.
    for (let round = 0; round < 5; round++) {
      const results = await Promise.all([
        rooms.joinRoom(room.code, randomUUID(), `Dee ${round}`),
        rooms.joinRoom(room.code, randomUUID(), `Eve ${round}`),
      ]);
      const outcomes = results.map((r) => (r.ok ? "ok" : r.error)).sort();
      expect(outcomes).toEqual(round === 0 ? ["ok", "room_full"] : ["room_full", "room_full"]);
    }

    const final = await rooms.getRoom(room.code);
    expect(final.ok && final.value.players).toHaveLength(4);
  });

  test("concurrent joins with the same name: exactly one gets it", async () => {
    const room = await rooms.createRoom(randomUUID(), "Ana");
    const results = await Promise.all([
      rooms.joinRoom(room.code, randomUUID(), "Ben"),
      rooms.joinRoom(room.code, randomUUID(), "BEN"),
    ]);
    expect(results.map((r) => (r.ok ? "ok" : r.error)).sort()).toEqual(["name_taken", "ok"]);
  });

  test("a code collision is retried with a new code", async () => {
    const taken = await rooms.createRoom(randomUUID(), "Ana");
    const codes = [taken.code, taken.code, "Q3VNJ8"];
    const colliding = createRoomService({
      db: db.pool,
      events,
      generateCode: () => codes.shift()!,
    });

    const room = await colliding.createRoom(randomUUID(), "Ben");
    expect(room.code).toBe("Q3VNJ8");
    expect(codes).toEqual([]);
  });

  test("gives up after 5 collisions in a row", async () => {
    const taken = await rooms.createRoom(randomUUID(), "Ana");
    const colliding = createRoomService({ db: db.pool, events, generateCode: () => taken.code });
    await expect(colliding.createRoom(randomUUID(), "Ben")).rejects.toThrow(/rooms_code_key/);
  });

  describe("roomChanged", () => {
    test("fires on join, leave and settings changes", async () => {
      const owner = randomUUID();
      const ben = randomUUID();
      const { code } = await rooms.createRoom(owner, "Ana");
      expect(changed).toEqual([]);

      await rooms.joinRoom(code, ben, "Ben");
      expect(changed).toEqual([code]);
      await rooms.updateSettings(code, owner, { budget: 40 });
      expect(changed).toEqual([code, code]);
      await rooms.leaveRoom(code, ben);
      expect(changed).toEqual([code, code, code]);
    });

    test("doesn't fire when nothing changed", async () => {
      const owner = randomUUID();
      const ben = randomUUID();
      const { code } = await rooms.createRoom(owner, "Ana");
      await rooms.joinRoom(code, ben, "Ben");
      changed = [];

      await rooms.joinRoom(code, ben, "Ben"); // already in
      await rooms.leaveRoom(code, randomUUID()); // not in
      await rooms.joinRoom(code, randomUUID(), "ben"); // name_taken
      await rooms.updateSettings(code, ben, { budget: 40 }); // not_owner
      await rooms.leaveRoom(code, owner); // owner_cannot_leave
      await rooms.joinRoom("ZZZZZZ", ben, "Ben"); // room_not_found
      expect(changed).toEqual([]);
    });
  });

  test("a failed join leaves the room as it was", async () => {
    const { code } = await rooms.createRoom(randomUUID(), "Ana");
    const result = await rooms.joinRoom(code, randomUUID(), "ANA");
    expect(result).toEqual({ ok: false, error: "name_taken" });
    const room = await rooms.getRoom(code);
    expect(room.ok && room.value.players.map((p) => p.displayName)).toEqual(["Ana"]);
  });

  test("settings stored without a newer key read back with its default", async () => {
    const owner = randomUUID();
    const { code } = await rooms.createRoom(owner, "Ana");
    await db.pool.query(`update rooms set settings = settings - 'visibility' where code = $1`, [
      code,
    ]);
    const room = await rooms.getRoom(code);
    expect(room.ok && room.value.settings.visibility).toBe("private");
  });
});
