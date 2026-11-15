import { randomUUID } from "node:crypto";
import { DEFAULT_ROOM_SETTINGS, type RoomStatus, type RoomView } from "@draft/api";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import type { RoomError } from "./errors.ts";
import { RoomEvents } from "./events.ts";
import { createRoomService, ROOM_LIST_LIMIT, type Result, type RoomService } from "./service.ts";

/** The value of a Result that must have succeeded. */
function value<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(`expected ok, got ${result.error}`);
  return result.value;
}

const failure = (error: RoomError) => ({ ok: false, error });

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

  /** Moves a room out of the lobby, as starting the draft will. */
  const setStatus = (code: string, status: RoomStatus) =>
    db.pool.query("update rooms set status = $2 where code = $1", [code, status]);

  /** A room with its owner (Ana) and a second player (Ben), plus `extra` more players. */
  async function lobby(extra = 0) {
    const owner = randomUUID();
    const player = randomUUID();
    const { code } = await rooms.createRoom(owner, "Ana");
    value(await rooms.joinRoom(code, player, "Ben"));
    for (let i = 0; i < extra; i++) value(await rooms.joinRoom(code, randomUUID(), `Extra ${i}`));
    changed = [];
    return { owner, player, stranger: randomUUID(), code };
  }

  const names = async (code: string) =>
    value(await rooms.getRoom(code)).players.map((player) => player.displayName);

  describe("createRoom", () => {
    test("makes the creator the owner and only player, with default settings", async () => {
      const owner = randomUUID();
      const room = await rooms.createRoom(owner, "Ana");
      expect(room).toEqual<RoomView>({
        code: expect.stringMatching(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/),
        status: "lobby",
        settings: DEFAULT_ROOM_SETTINGS,
        players: [{ playerId: owner, displayName: "Ana", isOwner: true }],
        maxPlayers: 4,
        createdAt: expect.any(String),
        you: { joined: true, isOwner: true },
      });
    });

    test("uses the settings given, and defaults for the rest", async () => {
      const room = await rooms.createRoom(randomUUID(), "Ana", {
        budget: 100,
        visibility: "public",
      });
      expect(room.settings).toEqual({
        ...DEFAULT_ROOM_SETTINGS,
        budget: 100,
        visibility: "public",
      });
    });
  });

  describe("getRoom", () => {
    test("leaves out `you` without a viewer", async () => {
      const { code } = await lobby();
      expect(value(await rooms.getRoom(code))).not.toHaveProperty("you");
    });

    test("`you` says whether the viewer is in the room, and owns it", async () => {
      const { owner, player, stranger, code } = await lobby();
      const you = async (viewer: string) => value(await rooms.getRoom(code, viewer)).you;
      expect(await you(owner)).toEqual({ joined: true, isOwner: true });
      expect(await you(player)).toEqual({ joined: true, isOwner: false });
      expect(await you(stranger)).toEqual({ joined: false, isOwner: false });
    });

    test("fails with room_not_found for an unknown code", async () => {
      expect(await rooms.getRoom("ZZZZZZ")).toEqual(failure("room_not_found"));
    });
  });

  describe("listRoomsForPlayer", () => {
    test("lists the rooms the player created or joined, most recently joined first", async () => {
      const me = randomUUID();
      const other = randomUUID();
      const mine = await rooms.createRoom(me, "Me");
      const theirs = await rooms.createRoom(other, "Other");
      await rooms.createRoom(other, "Other"); // not mine
      value(await rooms.joinRoom(theirs.code, me, "Me"));

      expect(await rooms.listRoomsForPlayer(me)).toEqual([
        { code: theirs.code, status: "lobby", players: 2, maxPlayers: 4, isOwner: false },
        { code: mine.code, status: "lobby", players: 1, maxPlayers: 4, isOwner: true },
      ]);
    });

    test("is empty for a player in no rooms", async () => {
      expect(await rooms.listRoomsForPlayer(randomUUID())).toEqual([]);
    });
  });

  describe("listOpenLobbies", () => {
    // Its own database, so rooms from other tests don't show up.
    const lobbyDb = useTestDatabase();
    let lobbies: RoomService;
    beforeAll(() => {
      lobbies = createRoomService({ db: lobbyDb.pool, events: new RoomEvents() });
    });

    async function make(settings: object, players = 1, status: RoomStatus = "lobby") {
      const { code } = await lobbies.createRoom(randomUUID(), "Owner", settings);
      for (let i = 1; i < players; i++) {
        value(await lobbies.joinRoom(code, randomUUID(), `Player ${i}`));
      }
      if (status !== "lobby") {
        await lobbyDb.pool.query("update rooms set status = $2 where code = $1", [code, status]);
      }
      return code;
    }

    test("lists only public rooms in the lobby with a free seat, newest first", async () => {
      const cases = [
        { name: "public", code: await make({ visibility: "public" }), listed: true },
        { name: "private by default", code: await make({}), listed: false },
        { name: "private", code: await make({ visibility: "private" }), listed: false },
        { name: "public, 3 players", code: await make({ visibility: "public" }, 3), listed: true },
        { name: "public, full", code: await make({ visibility: "public" }, 4), listed: false },
        {
          name: "public, drafting",
          code: await make({ visibility: "public" }, 2, "drafting"),
          listed: false,
        },
        {
          name: "public, voting",
          code: await make({ visibility: "public" }, 2, "voting"),
          listed: false,
        },
        {
          name: "public, closed",
          code: await make({ visibility: "public" }, 2, "closed"),
          listed: false,
        },
      ];

      const listed = await lobbies.listOpenLobbies();
      expect(listed.map((room) => room.code)).toEqual(
        cases
          .filter((c) => c.listed)
          .map((c) => c.code)
          .reverse(),
      );
      expect(listed[0]).toEqual({
        code: cases[3]!.code,
        status: "lobby",
        players: 3,
        maxPlayers: 4,
      });
    });

    test(`lists at most ${ROOM_LIST_LIMIT}`, async () => {
      for (let i = 0; i <= ROOM_LIST_LIMIT; i++) await make({ visibility: "public" });
      expect(await lobbies.listOpenLobbies()).toHaveLength(ROOM_LIST_LIMIT);
    });
  });

  describe("joinRoom", () => {
    test("adds the player after the others, and returns the room as they see it", async () => {
      const owner = randomUUID();
      const ben = randomUUID();
      const { code } = await rooms.createRoom(owner, "Ana");

      const room = value(await rooms.joinRoom(code, ben, "Ben"));
      expect(room.players).toEqual([
        { playerId: owner, displayName: "Ana", isOwner: true },
        { playerId: ben, displayName: "Ben", isOwner: false },
      ]);
      expect(room.you).toEqual({ joined: true, isOwner: false });
    });

    test("is idempotent for a player already in, even under another name or after the start", async () => {
      const { player, code } = await lobby();
      const before = value(await rooms.getRoom(code, player));

      await setStatus(code, "drafting");
      const again = value(await rooms.joinRoom(code, player, "Benjamin"));
      expect(again).toEqual({ ...before, status: "drafting" });
      expect(changed).toEqual([]);
    });

    test.each<{ name: string; error: RoomError; extra?: number; status?: RoomStatus; as?: string }>(
      [
        { name: "an unknown room", error: "room_not_found" },
        { name: "a room that's drafting", error: "room_locked", status: "drafting" },
        { name: "a room that's voting", error: "room_locked", status: "voting" },
        { name: "a closed room", error: "room_locked", status: "closed" },
        { name: "a full room", error: "room_full", extra: 2 },
        { name: "a taken name", error: "name_taken", as: "Ben" },
        { name: "a taken name in another case", error: "name_taken", as: "bEN" },
      ],
    )("fails with $error for $name", async ({ error, extra, status, as = "Cal" }) => {
      const { stranger, code } = await lobby(extra);
      if (status) await setStatus(code, status);
      const target = error === "room_not_found" ? "ZZZZZZ" : code;

      expect(await rooms.joinRoom(target, stranger, as)).toEqual(failure(error));
    });
  });

  describe("leaveRoom", () => {
    test("removes the player", async () => {
      const { player, code } = await lobby();
      expect(await rooms.leaveRoom(code, player)).toEqual({ ok: true, value: undefined });
      expect(await names(code)).toEqual(["Ana"]);
    });

    test("does nothing for a player who isn't in the room", async () => {
      const { stranger, code } = await lobby();
      expect(await rooms.leaveRoom(code, stranger)).toEqual({ ok: true, value: undefined });
      expect(await names(code)).toEqual(["Ana", "Ben"]);
    });

    test("fails with room_not_found for an unknown room", async () => {
      expect(await rooms.leaveRoom("ZZZZZZ", randomUUID())).toEqual(failure("room_not_found"));
    });

    test("fails with room_locked once the draft has started", async () => {
      const { player, code } = await lobby();
      await setStatus(code, "drafting");
      expect(await rooms.leaveRoom(code, player)).toEqual(failure("room_locked"));
      expect(await names(code)).toEqual(["Ana", "Ben"]);
    });

    test("fails with owner_cannot_leave for the owner", async () => {
      const { owner, code } = await lobby();
      expect(await rooms.leaveRoom(code, owner)).toEqual(failure("owner_cannot_leave"));
    });
  });

  describe("updateSettings", () => {
    test("a partial update keeps the other values, and is saved", async () => {
      const { owner, code } = await lobby();
      const first = value(
        await rooms.updateSettings(code, owner, { budget: 50, votingAudience: "link" }),
      );
      expect(first.settings).toEqual({
        ...DEFAULT_ROOM_SETTINGS,
        budget: 50,
        votingAudience: "link",
      });

      value(await rooms.updateSettings(code, owner, { bidTimeoutSec: 20 }));
      expect(value(await rooms.getRoom(code)).settings).toEqual({
        ...DEFAULT_ROOM_SETTINGS,
        budget: 50,
        votingAudience: "link",
        bidTimeoutSec: 20,
      });
    });

    test.each<{
      name: string;
      error: RoomError;
      who: "player" | "stranger" | "owner";
      status?: RoomStatus;
    }>([
      { name: "another player", error: "not_owner", who: "player" },
      { name: "someone not in the room", error: "not_owner", who: "stranger" },
      {
        name: "the owner once the draft has started",
        error: "room_locked",
        who: "owner",
        status: "drafting",
      },
    ])("fails with $error for $name", async ({ error, who, status }) => {
      const room = await lobby();
      if (status) await setStatus(room.code, status);
      expect(await rooms.updateSettings(room.code, room[who], { budget: 40 })).toEqual(
        failure(error),
      );
      expect(value(await rooms.getRoom(room.code)).settings.budget).toBe(
        DEFAULT_ROOM_SETTINGS.budget,
      );
    });

    test("fails with room_not_found for an unknown room", async () => {
      expect(await rooms.updateSettings("ZZZZZZ", randomUUID(), { budget: 40 })).toEqual(
        failure("room_not_found"),
      );
    });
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
