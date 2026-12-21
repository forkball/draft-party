import { randomUUID } from "node:crypto";
import {
  DEFAULT_ROOM_SETTINGS,
  PLAYER_COLORS,
  type RoomSettingsPatch,
  type RoomStatus,
  type RoomView,
} from "@draft/api";
import {
  DEFAULT_MAX_PLAYERS,
  LOT_BREAK_MS,
  MAX_PLAYERS,
  MIN_TIER_SIZE,
  TIER_COUNT,
  type DraftState,
} from "@draft/game";
import type { Artist } from "@draft/catalog";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { setRoomStatus } from "../test/rooms.ts";
import type { RoomError, StartDraftError } from "./errors.ts";
import { RoomEvents } from "../shared/room-events.ts";
import { createRoomService, ROOM_LIST_LIMIT, type RoomService } from "./service.ts";
import { fail } from "../shared/result.ts";
import { value } from "../test/result.ts";

const failure = fail<RoomError | StartDraftError>;

/** The service's clock in these tests. */
const NOW = Date.parse("2026-11-18T12:00:00Z");

describeWithDatabase("room service", () => {
  const db = useTestDatabase();
  let events: RoomEvents;
  let rooms: RoomService;
  let changed: string[];

  beforeAll(() => {
    events = new RoomEvents();
    events.on("roomChanged", (code) => changed.push(code));
    rooms = createRoomService({ db: db.pool, events, catalog: testCatalog(), clock: () => NOW });
  });
  beforeEach(() => {
    changed = [];
  });

  /** Moves a room out of the lobby, as starting the draft will. */
  const setStatus = (code: string, status: RoomStatus) => setRoomStatus(db.pool, code, status);

  /**
   * A room with its owner (Ana) and a second player (Ben), plus `extra` more
   * players, all ready unless `ready` is false.
   */
  async function lobby(extra = 0, { ready = true } = {}) {
    const owner = randomUUID();
    const player = randomUUID();
    const { code } = value(await rooms.createRoom(owner, "Ana"));
    const others = [player, ...Array.from({ length: extra }, () => randomUUID())];
    for (const [i, id] of others.entries()) {
      value(await rooms.joinRoom(code, id, i === 0 ? "Ben" : `Extra ${i - 1}`));
      if (ready) value(await rooms.updatePlayer(code, id, { ready: true }));
    }
    changed = [];
    return { owner, player, others, stranger: randomUUID(), code };
  }

  /** Starts the draft of a full room created on `service` with `settings`. */
  async function startFull(service: RoomService, settings: RoomSettingsPatch): Promise<string> {
    const owner = randomUUID();
    const { code } = value(await service.createRoom(owner, "Ana", settings));
    for (let i = 1; i < DEFAULT_MAX_PLAYERS; i++) {
      const id = randomUUID();
      value(await service.joinRoom(code, id, `Player ${i}`));
      value(await service.updatePlayer(code, id, { ready: true }));
    }
    value(await service.startDraft(code, owner));
    return code;
  }

  const names = async (code: string) =>
    value(await rooms.getRoom(code)).players.map((player) => player.displayName);

  describe("createRoom", () => {
    test("makes the creator the owner and only player, with default settings", async () => {
      const owner = randomUUID();
      const room = value(await rooms.createRoom(owner, "Ana"));
      expect(room).toEqual<RoomView>({
        code: expect.stringMatching(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/),
        status: "lobby",
        settings: DEFAULT_ROOM_SETTINGS,
        players: [
          { playerId: owner, displayName: "Ana", color: "blue", isOwner: true, ready: true },
        ],
        maxPlayers: 4,
        createdAt: expect.any(String),
        you: { playerId: owner, joined: true, isOwner: true },
      });
    });

    test("uses the settings given, and defaults for the rest", async () => {
      const room = value(
        await rooms.createRoom(randomUUID(), "Ana", {
          budget: 100,
          visibility: "public",
        }),
      );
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
      expect(await you(owner)).toEqual({ playerId: owner, joined: true, isOwner: true });
      expect(await you(player)).toEqual({ playerId: player, joined: true, isOwner: false });
      expect(await you(stranger)).toEqual({ playerId: stranger, joined: false, isOwner: false });
    });

    test("fails with room_not_found for an unknown code", async () => {
      expect(await rooms.getRoom("ZZZZZZ")).toEqual(failure("room_not_found"));
    });

    test("while voting is open, hides who's who, and their colors, from anyone but the players", async () => {
      const { owner, stranger, code } = await lobby();
      // The window is long past NOW only for closed rooms: this one is still open.
      await db.pool.query(
        `update rooms set status = 'voting', ballot_format = 'ranked', draft_completed_at = $2,
          voting_opens_at = $2, voting_closes_at = $2::timestamptz + interval '1 day' where code = $1`,
        [code, new Date(NOW)],
      );
      const players = async (viewer?: string, options?: { forPlayers: boolean }) =>
        value(await rooms.getRoom(code, viewer, options)).players.map(
          ({ displayName, isOwner, color }) => [displayName, isOwner, color],
        );
      expect(await players(owner)).toEqual([
        ["Ana", true, "blue"],
        ["Ben", false, "orange"],
      ]);
      // The room server's updates only go to the players.
      expect(await players(undefined, { forPlayers: true })).toEqual(await players(owner));
      for (const viewer of [stranger, undefined]) {
        expect(await players(viewer)).toEqual([
          ["Lineup A", false, null],
          ["Lineup B", false, null],
        ]);
      }
      await setStatus(code, "closed");
      expect((await players(stranger)).map(([name]) => name).sort()).toEqual(["Ana", "Ben"]);
    });
  });

  describe("no new room while in an open one", () => {
    test("an owner can't create a second room while the first is in the lobby or drafting", async () => {
      const owner = randomUUID();
      const { code } = value(await rooms.createRoom(owner, "Ana"));

      expect(await rooms.createRoom(owner, "Ana")).toEqual(failure("already_in_room"));
      await setStatus(code, "drafting");
      expect(await rooms.createRoom(owner, "Ana")).toEqual(failure("already_in_room"));
      expect(await rooms.listRoomsForPlayer(owner)).toHaveLength(1);
    });

    test.each<RoomStatus>(["voting", "closed"])(
      "an owner whose room is %s can create another",
      async (status) => {
        const owner = randomUUID();
        const { code } = value(await rooms.createRoom(owner, "Ana"));
        await setStatus(code, status);

        expect((await rooms.createRoom(owner, "Ana")).ok).toBe(true);
      },
    );

    test("deleting the room lets the owner create another", async () => {
      const owner = randomUUID();
      const { code } = value(await rooms.createRoom(owner, "Ana"));
      value(await rooms.deleteRoom(code, owner));

      expect((await rooms.createRoom(owner, "Ana")).ok).toBe(true);
    });

    test("a player in someone else's open room can't create one", async () => {
      const { player, code } = await lobby();

      expect(await rooms.createRoom(player, "Ben")).toEqual(failure("already_in_room"));
      await setStatus(code, "drafting");
      expect(await rooms.createRoom(player, "Ben")).toEqual(failure("already_in_room"));
    });

    test("a player whose room is over can create one", async () => {
      const { player, code } = await lobby();
      await setStatus(code, "voting");

      expect((await rooms.createRoom(player, "Ben")).ok).toBe(true);
    });

    test("two creates at once: exactly one gets a room", async () => {
      for (let round = 0; round < 5; round++) {
        const owner = randomUUID();
        const results = await Promise.all([
          rooms.createRoom(owner, "Ana"),
          rooms.createRoom(owner, "Ana"),
        ]);
        expect(results.filter((result) => result.ok)).toHaveLength(1);
        expect(results.filter((result) => !result.ok)).toEqual([failure("already_in_room")]);
      }
    });
  });

  describe("hosting from the shared display", () => {
    /** A room its owner hosts without a seat, with Ana and Ben in it, ready unless `ready` is false. */
    async function hosted({ ready = true } = {}) {
      const host = randomUUID();
      const players = [randomUUID(), randomUUID()];
      const { code } = value(await rooms.createRoom(host, undefined));
      for (const [i, id] of players.entries()) {
        value(await rooms.joinRoom(code, id, i === 0 ? "Ana" : "Ben"));
        if (ready) value(await rooms.updatePlayer(code, id, { ready: true }));
      }
      changed = [];
      return { host, players, code };
    }

    test("without a name, the creator owns the room without a seat, and its display is on", async () => {
      const host = randomUUID();
      const room = value(await rooms.createRoom(host, undefined, { display: false, budget: 50 }));
      expect(room).toMatchObject({
        status: "lobby",
        settings: { ...DEFAULT_ROOM_SETTINGS, display: true, budget: 50 },
        players: [],
        you: { playerId: host, joined: false, isOwner: true },
      });
    });

    test("the host can't create another room while theirs is open", async () => {
      const host = randomUUID();
      const { code } = value(await rooms.createRoom(host, undefined));

      expect(await rooms.createRoom(host, undefined)).toEqual(failure("already_in_room"));
      expect(await rooms.createRoom(host, "Ana")).toEqual(failure("already_in_room"));
      await setStatus(code, "voting");
      expect((await rooms.createRoom(host, undefined)).ok).toBe(true);
    });

    test("the room is in the host's list, as one they host", async () => {
      const { host, code } = await hosted();
      expect(await rooms.listRoomsForPlayer(host)).toEqual([
        { code, status: "lobby", players: 2, maxPlayers: 4, isOwner: true, hosting: true },
      ]);
    });

    test("the host takes no seat: the players fill the room", async () => {
      const { host, code } = await hosted();
      value(await rooms.updateSettings(code, host, { maxPlayers: 2 }));
      expect(await rooms.joinRoom(code, randomUUID(), "Cy")).toEqual(failure("room_full"));
    });

    test("the draft waits for every player to be ready, then the host starts it without playing", async () => {
      const { host, players, code } = await hosted({ ready: false });
      value(await rooms.updatePlayer(code, players[0]!, { ready: true }));
      expect(await rooms.startDraft(code, host)).toEqual(failure("players_not_ready"));
      value(await rooms.updatePlayer(code, players[1]!, { ready: true }));

      const { state } = value(await rooms.startDraft(code, host));
      expect(state.order).toHaveLength(2);
      expect(state.order).toEqual(expect.arrayContaining(players));
    });

    test("the display can't be turned off, but the rest can change", async () => {
      const { host, code } = await hosted();
      expect(await rooms.updateSettings(code, host, { display: false })).toEqual(
        failure("display_required"),
      );
      expect(value(await rooms.updateSettings(code, host, { budget: 40 })).settings).toMatchObject({
        display: true,
        budget: 40,
      });
    });

    test("the host can delete the room", async () => {
      const { host, code } = await hosted();
      value(await rooms.deleteRoom(code, host));
      expect(await rooms.getRoom(code)).toEqual(failure("room_not_found"));
    });
  });

  describe("listRoomsForPlayer", () => {
    test("lists the rooms the player created or joined, most recently joined first", async () => {
      const me = randomUUID();
      const other = randomUUID();
      const mine = value(await rooms.createRoom(me, "Me", { maxPlayers: 3 }));
      const theirs = value(await rooms.createRoom(other, "Other"));
      value(await rooms.createRoom(randomUUID(), "Other")); // not mine
      value(await rooms.joinRoom(theirs.code, me, "Me"));

      expect(await rooms.listRoomsForPlayer(me)).toEqual([
        { code: theirs.code, status: "lobby", players: 2, maxPlayers: 4, isOwner: false },
        { code: mine.code, status: "lobby", players: 1, maxPlayers: 3, isOwner: true },
      ]);
    });

    test("leaves out closed rooms", async () => {
      const me = randomUUID();
      const codes: Partial<Record<RoomStatus, string>> = {};
      // In this order, because a player can't create a room while in one that's open.
      for (const status of ["closed", "voting", "drafting"] as const) {
        const { code } = value(await rooms.createRoom(me, "Me"));
        await setStatus(code, status);
        codes[status] = code;
      }

      const listed = await rooms.listRoomsForPlayer(me);
      expect(listed.map(({ code, status }) => ({ code, status }))).toEqual([
        { code: codes.drafting, status: "drafting" },
        { code: codes.voting, status: "voting" },
      ]);
    });

    test("is empty for a player in no rooms", async () => {
      expect(await rooms.listRoomsForPlayer(randomUUID())).toEqual([]);
    });
  });

  describe("listOpenLobbies", () => {
    // A database of its own for each test, so rooms from other tests don't show up.
    const lobbyDb = useTestDatabase({ perTest: true });
    let lobbies: RoomService;
    beforeEach(() => {
      lobbies = createRoomService({
        db: lobbyDb.pool,
        events: new RoomEvents(),
        catalog: testCatalog(),
        clock: () => NOW,
      });
    });

    async function make(settings: object, players = 1, status: RoomStatus = "lobby") {
      const { code } = value(await lobbies.createRoom(randomUUID(), "Owner", settings));
      for (let i = 1; i < players; i++) {
        value(await lobbies.joinRoom(code, randomUUID(), `Player ${i}`));
      }
      if (status !== "lobby") await setRoomStatus(lobbyDb.pool, code, status);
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
          name: "public, full at its own limit",
          code: await make({ visibility: "public", maxPlayers: 2 }, 2),
          listed: false,
        },
        {
          name: "public, a seat left under its own limit",
          code: await make({ visibility: "public", maxPlayers: 3 }, 2),
          listed: true,
        },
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
      expect(listed.find((room) => room.code === cases[3]!.code)).toEqual({
        code: cases[3]!.code,
        status: "lobby",
        players: 3,
        maxPlayers: 4,
      });
      expect(listed[0]).toEqual({
        code: cases[6]!.code,
        status: "lobby",
        players: 2,
        maxPlayers: 3,
      });
    });

    test("lists a room saved before maxPlayers was a setting, with the default limit", async () => {
      const code = await make({ visibility: "public" }, 3);
      await lobbyDb.pool.query("update rooms set settings = settings - 'maxPlayers'");

      expect(await lobbies.listOpenLobbies()).toContainEqual(
        expect.objectContaining({ code, maxPlayers: DEFAULT_MAX_PLAYERS }),
      );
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
      const { code } = value(await rooms.createRoom(owner, "Ana"));

      const room = value(await rooms.joinRoom(code, ben, "Ben"));
      expect(room.players).toEqual([
        { playerId: owner, displayName: "Ana", color: "blue", isOwner: true, ready: true },
        { playerId: ben, displayName: "Ben", color: "orange", isOwner: false, ready: false },
      ]);
      expect(room.you).toEqual({ playerId: ben, joined: true, isOwner: false });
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

    test("fails with room_full once the room's own limit is reached", async () => {
      const { owner, stranger, code } = await lobby();
      value(await rooms.updateSettings(code, owner, { maxPlayers: 2 }));

      expect(await rooms.joinRoom(code, stranger, "Cal")).toEqual(failure("room_full"));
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

  describe("deleteRoom", () => {
    test("deletes the room and its players, and tells the room server", async () => {
      const { owner, player, code } = await lobby();

      expect(await rooms.deleteRoom(code, owner)).toEqual({ ok: true, value: undefined });
      expect(await rooms.getRoom(code)).toEqual(failure("room_not_found"));
      expect(await rooms.listRoomsForPlayer(player)).toEqual([]);
      expect(changed).toEqual([code]);
    });

    test("deletes a room whose draft has started, which cancels the draft", async () => {
      const { owner, code } = await lobby();
      await setStatus(code, "drafting");

      expect(await rooms.deleteRoom(code, owner)).toEqual({ ok: true, value: undefined });
      expect(await rooms.getRoom(code)).toEqual(failure("room_not_found"));
      expect(changed).toEqual([code]);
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
        name: "another player once the draft has started",
        error: "not_owner",
        who: "player",
        status: "drafting",
      },
      { name: "the owner while voting", error: "draft_finished", who: "owner", status: "voting" },
    ])("fails with $error for $name, and keeps the room", async ({ error, who, status }) => {
      const room = await lobby();
      if (status) await setStatus(room.code, status);

      expect(await rooms.deleteRoom(room.code, room[who])).toEqual(failure(error));
      expect((await rooms.getRoom(room.code)).ok).toBe(true);
      expect(changed).toEqual([]);
    });

    test("fails with room_not_found for an unknown room", async () => {
      expect(await rooms.deleteRoom("ZZZZZZ", randomUUID())).toEqual(failure("room_not_found"));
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

    test("changes the player limit, down to how many are already in", async () => {
      const { owner, stranger, code } = await lobby(1);

      const room = value(await rooms.updateSettings(code, owner, { maxPlayers: 3 }));
      expect(room.settings.maxPlayers).toBe(3);
      expect(room.maxPlayers).toBe(3);
      expect(await rooms.joinRoom(code, stranger, "Dee")).toEqual(failure("room_full"));
    });

    test("fails with too_many_players below how many are already in", async () => {
      const { owner, code } = await lobby(1);
      changed = [];

      expect(await rooms.updateSettings(code, owner, { maxPlayers: 2 })).toEqual(
        failure("too_many_players"),
      );
      expect(value(await rooms.getRoom(code)).maxPlayers).toBe(DEFAULT_MAX_PLAYERS);
      expect(changed).toEqual([]);
    });

    test("fails with room_not_found for an unknown room", async () => {
      expect(await rooms.updateSettings("ZZZZZZ", randomUUID(), { budget: 40 })).toEqual(
        failure("room_not_found"),
      );
    });

    test("a change clears everyone's ready, and saving the same values doesn't", async () => {
      const { owner, code } = await lobby(1);
      const readiness = async () =>
        value(await rooms.getRoom(code)).players.map((player) => player.ready);

      value(await rooms.updateSettings(code, owner, { budget: DEFAULT_ROOM_SETTINGS.budget }));
      expect(await readiness()).toEqual([true, true, true]);

      value(await rooms.updateSettings(code, owner, { budget: 40 }));
      // The owner is always ready.
      expect(await readiness()).toEqual([true, false, false]);
    });
  });

  describe("updatePlayer: ready", () => {
    test("a player says they're ready, and takes it back", async () => {
      const { player, code } = await lobby(0, { ready: false });
      const readyOf = (room: RoomView) => room.players.find((p) => p.playerId === player)?.ready;

      expect(readyOf(value(await rooms.updatePlayer(code, player, { ready: true })))).toBe(true);
      expect(changed).toEqual([code]);
      expect(readyOf(value(await rooms.getRoom(code)))).toBe(true);
      expect(readyOf(value(await rooms.updatePlayer(code, player, { ready: false })))).toBe(false);
    });

    test("the owner stays ready", async () => {
      const { owner, code } = await lobby();
      const room = value(await rooms.updatePlayer(code, owner, { ready: false }));
      expect(room.players[0]).toMatchObject({ playerId: owner, ready: true });
    });

    test.each<{ name: string; error: RoomError; who: "player" | "stranger"; status?: RoomStatus }>([
      { name: "someone not in the room", error: "not_a_player", who: "stranger" },
      { name: "a draft that started", error: "room_locked", who: "player", status: "drafting" },
    ])("fails with $error for $name", async ({ error, who, status }) => {
      const room = await lobby(0, { ready: false });
      if (status) await setStatus(room.code, status);
      expect(await rooms.updatePlayer(room.code, room[who], { ready: true })).toEqual(
        failure(error),
      );
      expect(changed).toEqual([]);
    });

    test("fails with room_not_found for an unknown room", async () => {
      expect(await rooms.updatePlayer("ZZZZZZ", randomUUID(), { ready: true })).toEqual(
        failure("room_not_found"),
      );
    });
  });

  describe("colors", () => {
    const colors = async (code: string) =>
      value(await rooms.getRoom(code)).players.map((player) => player.color);

    test("the creator gets the color they ask for, or the first", async () => {
      expect(value(await rooms.createRoom(randomUUID(), "Ana", {}, "teal")).players[0]?.color).toBe(
        "teal",
      );
      expect(value(await rooms.createRoom(randomUUID(), "Ana")).players[0]?.color).toBe(
        PLAYER_COLORS[0],
      );
    });

    test("a player who joins gets the color they ask for when it's free", async () => {
      const { code } = value(await rooms.createRoom(randomUUID(), "Ana"));
      value(await rooms.joinRoom(code, randomUUID(), "Ben", "red"));
      expect(await colors(code)).toEqual(["blue", "red"]);
    });

    test("a player who asks for a taken color, or none, gets the first free one", async () => {
      const { code } = value(await rooms.createRoom(randomUUID(), "Ana", {}, "orange"));
      value(await rooms.joinRoom(code, randomUUID(), "Ben", "orange"));
      value(await rooms.joinRoom(code, randomUUID(), "Cal"));
      expect(await colors(code)).toEqual(["orange", "blue", "green"]);
    });

    test("a full room has a different color for every player", async () => {
      const { code } = value(
        await rooms.createRoom(randomUUID(), "Ana", { maxPlayers: MAX_PLAYERS }),
      );
      for (let i = 1; i < MAX_PLAYERS; i++) {
        value(await rooms.joinRoom(code, randomUUID(), `Player ${i}`, "blue"));
      }
      expect([...(await colors(code))].sort()).toEqual([...PLAYER_COLORS].sort());
    });

    test("joining again keeps the color", async () => {
      const { player, code } = await lobby();
      value(await rooms.joinRoom(code, player, "Ben", "red"));
      expect(await colors(code)).toEqual(["blue", "orange"]);
    });

    test("a player changes their color, and everyone keeps their ready", async () => {
      const { player, code } = await lobby(1);
      const room = value(await rooms.updatePlayer(code, player, { color: "purple" }));
      expect(room.players.map((p) => p.color)).toEqual(["blue", "purple", "green"]);
      expect(room.players.every((p) => p.ready)).toBe(true);
      expect(changed).toEqual([code]);
      expect(await colors(code)).toEqual(["blue", "purple", "green"]);
    });

    test("a color and ready change together", async () => {
      const { player, code } = await lobby(0, { ready: false });
      const room = value(await rooms.updatePlayer(code, player, { color: "pink", ready: true }));
      expect(room.players[1]).toMatchObject({ color: "pink", ready: true });
    });

    test("asking for the color you have changes nothing", async () => {
      const { player, code } = await lobby();
      const room = value(await rooms.updatePlayer(code, player, { color: "orange" }));
      expect(room.players[1]?.color).toBe("orange");
    });

    test("a freed color can be taken", async () => {
      const { owner, player, code } = await lobby();
      value(await rooms.updatePlayer(code, player, { color: "yellow" }));
      value(await rooms.updatePlayer(code, owner, { color: "orange" }));
      expect(await colors(code)).toEqual(["orange", "yellow"]);
    });

    test.each<{ name: string; error: RoomError; who: "player" | "stranger"; status?: RoomStatus }>([
      { name: "a color someone has", error: "color_taken", who: "player" },
      { name: "someone not in the room", error: "not_a_player", who: "stranger" },
      { name: "a draft that started", error: "room_locked", who: "player", status: "drafting" },
    ])("fails with $error for $name", async ({ error, who, status }) => {
      const room = await lobby();
      if (status) await setStatus(room.code, status);
      // Blue is the owner's.
      expect(await rooms.updatePlayer(room.code, room[who], { color: "blue" })).toEqual(
        failure(error),
      );
      expect(changed).toEqual([]);
      expect(await colors(room.code)).toEqual(["blue", "orange"]);
    });

    test("a taken color doesn't change ready either", async () => {
      const { player, code } = await lobby(0, { ready: false });
      expect(await rooms.updatePlayer(code, player, { color: "blue", ready: true })).toEqual(
        failure("color_taken"),
      );
      expect(value(await rooms.getRoom(code)).players[1]?.ready).toBe(false);
    });
  });

  describe("startDraft", () => {
    /** Everything starting a draft saves, read straight from the tables. */
    async function saved(code: string) {
      const one = async (sql: string) => (await db.pool.query(sql, [code])).rows;
      const [room] = await one("select id, status, started_at from rooms where code = $1");
      const where = "where room_id = (select id from rooms where code = $1)";
      return {
        room,
        positions: await one(
          `select player_id, draft_position from room_players ${where} order by draft_position`,
        ),
        artists: await one(`select artist_id, name, popularity, tier from room_artists ${where}`),
        states: await one(`select version, state from room_state ${where}`),
        events: await one(`select version, type, payload from room_events ${where}`),
      };
    }

    test("fixes the pool and the draft order, and saves the first state and event", async () => {
      const { owner, player, others, code } = await lobby(1);
      value(
        await rooms.updateSettings(code, owner, {
          budget: 50,
          openTimeoutSec: 20,
          skipsPerPlayer: 1,
          tierOrder: "topDown",
        }),
      );
      // The change cleared their ready.
      for (const id of others) value(await rooms.updatePlayer(code, id, { ready: true }));
      changed = [];

      const { room, state } = value(await rooms.startDraft(code, owner));
      expect(room.status).toBe("drafting");
      expect(room).not.toHaveProperty("you");
      expect(state.order).toHaveLength(3);
      expect(state.order).toEqual(expect.arrayContaining([owner, player]));
      expect(state.settings).toEqual({
        openTimeoutMs: 20_000,
        bidTimeoutMs: 10_000,
        lotBreakMs: LOT_BREAK_MS,
        tierOrder: "topDown",
      });
      expect(Object.values(state.players).map((p) => p.budget)).toEqual([50, 50, 50]);
      expect(Object.values(state.players).map((p) => p.skipsLeft)).toEqual([1, 1, 1]);
      expect(state.lot).toMatchObject({ openerId: state.order[0], phase: "opening", tier: 1 });
      expect(state.lot!.deadline).toBe(NOW + 20_000);

      const rows = await saved(code);
      expect(rows.room).toMatchObject({ status: "drafting", started_at: new Date(NOW) });
      expect(rows.positions).toEqual(
        state.order.map((id, i) => ({ player_id: id, draft_position: i + 1 })),
      );
      // The 40 test artists, 8 per tier, the most popular first.
      expect(rows.artists).toHaveLength(40);
      expect(rows.artists).toContainEqual({
        artist_id: "artist-1",
        name: "Artist 1",
        popularity: 40,
        tier: 1,
      });
      expect(rows.artists).toContainEqual(
        expect.objectContaining({ artist_id: "artist-9", tier: 2 }),
      );
      expect(rows.artists).toContainEqual(
        expect.objectContaining({ artist_id: "artist-40", tier: 5 }),
      );
      expect(rows.states).toEqual([{ version: 1, state }]);
      expect(rows.events).toEqual([
        {
          version: 1,
          type: "draftStarted",
          payload: {
            options: {
              players: expect.any(Array),
              settings: {
                budget: 50,
                openTimeoutMs: 20_000,
                bidTimeoutMs: 10_000,
                skipsPerPlayer: 1,
                lotBreakMs: LOT_BREAK_MS,
                tierOrder: "topDown",
              },
              seed: expect.any(Number),
              now: NOW,
            },
            events: [expect.objectContaining({ type: "lotStarted", openerId: state.order[0] })],
          },
        },
      ]);
      // The room server announces the start itself.
      expect(changed).toEqual([]);
    });

    test("players can't join or leave once it has started", async () => {
      const { owner, player, stranger, code } = await lobby();
      value(await rooms.startDraft(code, owner));
      expect(await rooms.joinRoom(code, stranger, "Cal")).toEqual(failure("room_locked"));
      expect(await rooms.leaveRoom(code, player)).toEqual(failure("room_locked"));
    });

    test.each<{
      name: string;
      error: StartDraftError;
      who?: "player" | "stranger";
      players?: number;
      status?: RoomStatus;
      catalogSize?: number;
      ready?: boolean;
    }>([
      { name: "an unknown room", error: "room_not_found" },
      { name: "another player", error: "not_owner", who: "player" },
      { name: "someone not in the room", error: "not_owner", who: "stranger" },
      { name: "a room that's drafting", error: "room_locked", status: "drafting" },
      { name: "a room that's voting", error: "room_locked", status: "voting" },
      { name: "an owner alone in the room", error: "not_enough_players", players: 1 },
      { name: "a player who isn't ready", error: "players_not_ready", players: 3, ready: false },
      // 3 players need 6 artists per tier: 29 artists leave the last tier with 5.
      { name: "a catalog too small", error: "pool_too_small", players: 3, catalogSize: 29 },
    ])(
      "fails with $error for $name, and saves nothing",
      async ({ error, who, players = 2, status, catalogSize, ready = true }) => {
        const service = catalogSize
          ? createRoomService({
              db: db.pool,
              events,
              catalog: testCatalog(catalogSize),
              clock: () => NOW,
            })
          : rooms;
        const owner = randomUUID();
        const { code } = value(await service.createRoom(owner, "Ana"));
        const ids: Record<string, string> = { stranger: randomUUID() };
        for (let i = 1; i < players; i++) {
          ids.player = randomUUID();
          value(await service.joinRoom(code, ids.player, `Player ${i}`));
          // When some aren't ready, the first one is.
          if (ready || i === 1)
            value(await service.updatePlayer(code, ids.player, { ready: true }));
        }
        if (status) await setStatus(code, status);
        const target = error === "room_not_found" ? "ZZZZZZ" : code;

        expect(await service.startDraft(target, who ? ids[who]! : owner)).toEqual(failure(error));
        const rows = await saved(code);
        expect(rows.room.started_at).toBeNull();
        expect(rows.positions.every((p) => p.draft_position === null)).toBe(true);
        expect([rows.artists, rows.states, rows.events]).toEqual([[], [], []]);
      },
    );

    test(`a full room of ${MAX_PLAYERS} starts with ${MIN_TIER_SIZE} artists a tier`, async () => {
      const service = createRoomService({
        db: db.pool,
        events,
        catalog: testCatalog(MIN_TIER_SIZE * TIER_COUNT),
        clock: () => NOW,
      });
      const owner = randomUUID();
      const { code } = value(await service.createRoom(owner, "Ana", { maxPlayers: MAX_PLAYERS }));
      for (let i = 1; i < MAX_PLAYERS; i++) {
        const id = randomUUID();
        value(await service.joinRoom(code, id, `Player ${i}`));
        value(await service.updatePlayer(code, id, { ready: true }));
      }
      const { state } = value(await service.startDraft(code, owner));
      expect(state.order).toHaveLength(MAX_PLAYERS);
    });

    test("two concurrent starts: exactly one starts the draft", async () => {
      // Repeat, so a race that only loses sometimes still shows up.
      for (let round = 0; round < 5; round++) {
        const { owner, code } = await lobby();
        const results = await Promise.all([
          rooms.startDraft(code, owner),
          rooms.startDraft(code, owner),
        ]);
        expect(results.map((r) => (r.ok ? "ok" : r.error)).sort()).toEqual(["ok", "room_locked"]);
        const rows = await saved(code);
        expect(rows.states).toHaveLength(1);
        expect(rows.events).toHaveLength(1);
        const winner = results.find((r) => r.ok)!;
        expect((rows.states[0]!.state as DraftState).order).toEqual(value(winner).state.order);
      }
    });
  });

  test("two concurrent joins for the last seat: exactly one gets it", async () => {
    const room = value(await rooms.createRoom(randomUUID(), "Ana"));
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
    const room = value(await rooms.createRoom(randomUUID(), "Ana"));
    const results = await Promise.all([
      rooms.joinRoom(room.code, randomUUID(), "Ben"),
      rooms.joinRoom(room.code, randomUUID(), "BEN"),
    ]);
    expect(results.map((r) => (r.ok ? "ok" : r.error)).sort()).toEqual(["name_taken", "ok"]);
  });

  test("a code collision is retried with a new code", async () => {
    const taken = value(await rooms.createRoom(randomUUID(), "Ana"));
    const codes = [taken.code, taken.code, "Q3VNJ8"];
    const colliding = createRoomService({
      db: db.pool,
      events,
      catalog: testCatalog(),
      clock: () => NOW,
      generateCode: () => codes.shift()!,
    });

    const room = value(await colliding.createRoom(randomUUID(), "Ben"));
    expect(room.code).toBe("Q3VNJ8");
    expect(codes).toEqual([]);
  });

  test("gives up after 5 collisions in a row", async () => {
    const taken = value(await rooms.createRoom(randomUUID(), "Ana"));
    const colliding = createRoomService({
      db: db.pool,
      events,
      catalog: testCatalog(),
      clock: () => NOW,
      generateCode: () => taken.code,
    });
    await expect(colliding.createRoom(randomUUID(), "Ben")).rejects.toThrow(/rooms_code_key/);
  });

  describe("genres", () => {
    // Rock dominates the top: artist-1 to artist-60 are rock (the first 10 also folk), and
    // artist-61 to artist-100 are jazz. Across the whole catalog, jazz is tiers 4 and 5.
    const catalog: Artist[] = Array.from({ length: 100 }, (_, i) => ({
      id: `artist-${i + 1}`,
      name: `Artist ${i + 1}`,
      popularity: 100 - i,
      genres: i < 10 ? ["rock", "folk"] : i < 60 ? ["rock"] : ["jazz"],
    }));
    let service: RoomService;
    beforeAll(() => {
      service = createRoomService({
        db: db.pool,
        events,
        catalog: { getArtists: async () => catalog },
        clock: () => NOW,
      });
    });

    test("are kept in the catalog's order, without repeats", async () => {
      const room = value(
        await service.createRoom(randomUUID(), "Ana", { genres: ["jazz", "rock", "jazz"] }),
      );
      expect(room.settings.genres).toEqual(["rock", "jazz"]);
    });

    test("a room can't pick genres too small for its player limit", async () => {
      // 10 folk artists: 2 per tier, and even 2 players need 4.
      expect(await service.createRoom(randomUUID(), "Ana", { genres: ["folk"] })).toEqual(
        failure("too_few_artists"),
      );

      const owner = randomUUID();
      const { code } = value(await service.createRoom(owner, "Ana", { genres: ["jazz"] }));
      expect(await service.updateSettings(code, owner, { genres: ["folk"] })).toEqual(
        failure("too_few_artists"),
      );
      expect(value(await service.getRoom(code)).settings.genres).toEqual(["jazz"]);
      // Folk with jazz has 50.
      value(await service.updateSettings(code, owner, { genres: ["folk", "jazz"] }));
    });

    test("the draft's pool is the room's genres, tiered within them", async () => {
      const code = await startFull(service, { genres: ["jazz"] });

      const { rows } = await db.pool.query<{ artist_id: string; tier: number }>(
        `select artist_id, tier from room_artists
         where room_id = (select id from rooms where code = $1)`,
        [code],
      );
      expect(rows).toHaveLength(40);
      const tierOf = new Map(rows.map((row) => [row.artist_id, row.tier]));
      expect(tierOf.get("artist-61")).toBe(1);
      expect(tierOf.get("artist-68")).toBe(1);
      expect(tierOf.get("artist-69")).toBe(2);
      expect(tierOf.get("artist-100")).toBe(5);
      expect(tierOf.has("artist-1")).toBe(false);
    });
  });

  describe("decades", () => {
    // artist-1 to artist-50 have a 1980s top track, artist-51 to artist-100 a 2010s one.
    // artist-1 to artist-30 and artist-51 to artist-100 are rock, the rest pop.
    const catalog: Artist[] = Array.from({ length: 100 }, (_, i) => ({
      id: `artist-${i + 1}`,
      name: `Artist ${i + 1}`,
      popularity: 100 - i,
      genres: i < 30 || i >= 50 ? ["rock"] : ["pop"],
      years: i < 50 ? [1984] : [2015],
    }));
    let service: RoomService;
    beforeAll(() => {
      service = createRoomService({
        db: db.pool,
        events,
        catalog: { getArtists: async () => catalog },
        clock: () => NOW,
      });
    });

    test("are kept in order, without repeats", async () => {
      const room = value(
        await service.createRoom(randomUUID(), "Ana", { decades: [2010, 1980, 2010] }),
      );
      expect(room.settings.decades).toEqual([1980, 2010]);
    });

    test("a room can't pick decades and genres too small together for its player limit", async () => {
      // 30 1980s rock artists: 6 per tier, enough for 3 players, and the default limit is 4.
      expect(
        await service.createRoom(randomUUID(), "Ana", { genres: ["rock"], decades: [1980] }),
      ).toEqual(failure("too_few_artists"));
      value(
        await service.createRoom(randomUUID(), "Ana", {
          genres: ["rock"],
          decades: [1980],
          maxPlayers: 3,
        }),
      );

      const owner = randomUUID();
      const { code } = value(await service.createRoom(owner, "Ana", { genres: ["rock"] }));
      expect(await service.updateSettings(code, owner, { decades: [1980] })).toEqual(
        failure("too_few_artists"),
      );
      expect(value(await service.getRoom(code)).settings.decades).toEqual([]);
      value(await service.updateSettings(code, owner, { decades: [1980, 2010] }));
    });

    test("the draft's pool is the room's decades, tiered within them", async () => {
      const code = await startFull(service, { decades: [1980] });

      const { rows } = await db.pool.query<{ artist_id: string }>(
        `select artist_id from room_artists where room_id = (select id from rooms where code = $1)`,
        [code],
      );
      expect(rows.map((row) => row.artist_id).sort()).toEqual(
        catalog
          .slice(0, 50)
          .map((artist) => artist.id)
          .sort(),
      );
    });
  });

  describe("roomChanged", () => {
    test("fires on join, leave and settings changes", async () => {
      const owner = randomUUID();
      const ben = randomUUID();
      const { code } = value(await rooms.createRoom(owner, "Ana"));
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
      const { code } = value(await rooms.createRoom(owner, "Ana"));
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
    const { code } = value(await rooms.createRoom(randomUUID(), "Ana"));
    const result = await rooms.joinRoom(code, randomUUID(), "ANA");
    expect(result).toEqual({ ok: false, error: "name_taken" });
    const room = await rooms.getRoom(code);
    expect(room.ok && room.value.players.map((p) => p.displayName)).toEqual(["Ana"]);
  });

  test("settings stored without a newer key read back with its default", async () => {
    const owner = randomUUID();
    const { code } = value(await rooms.createRoom(owner, "Ana"));
    await db.pool.query(`update rooms set settings = settings - 'visibility' where code = $1`, [
      code,
    ]);
    const room = await rooms.getRoom(code);
    expect(room.ok && room.value.settings.visibility).toBe("private");
  });
});
