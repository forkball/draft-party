import { ERROR_STATUS, type ErrorCode, type RoomSummary, type RoomView } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { buildTestApp } from "../test/app.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { call, createRoom, join, newGuest, type TestGuest } from "../test/rooms.ts";

describeWithDatabase("room routes", () => {
  const db = useTestDatabase();
  let app: FastifyInstance;

  beforeAll(() => {
    app = buildTestApp(db.url);
  });
  afterAll(() => app.close());

  /** Moves a room out of the lobby, as starting the draft will. */
  const setStatus = (code: string, status: string) =>
    db.pool.query("update rooms set status = $2 where code = $1", [code, status]);

  describe("POST /api/rooms", () => {
    test("creates a room with the creator as owner and only player, and default settings", async () => {
      const owner = await newGuest(app);
      const response = await call(app, owner, "POST", "/api/rooms", { displayName: " Ana " });

      expect(response.statusCode).toBe(201);
      const room = response.json<RoomView>();
      expect(room.code).toMatch(/^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{6}$/);
      expect(room).toEqual({
        code: room.code,
        status: "lobby",
        settings: {
          budget: 30,
          openTimeoutSec: 15,
          bidTimeoutSec: 10,
          votingAudience: "players",
          votingWindowHours: 24,
          visibility: "private",
        },
        players: [{ playerId: owner.playerId, displayName: "Ana", isOwner: true }],
        maxPlayers: 4,
        createdAt: expect.any(String),
        you: { joined: true, isOwner: true },
      });
    });

    test("uses the settings given, and defaults for the rest", async () => {
      const room = await createRoom(app, await newGuest(app), {
        displayName: "Ana",
        settings: { budget: 100, visibility: "public" },
      });
      expect(room.settings).toMatchObject({ budget: 100, visibility: "public", bidTimeoutSec: 10 });
    });

    test.each([
      { body: undefined, field: "body" },
      { body: {}, field: "displayName" },
      { body: { displayName: "" }, field: "displayName" },
      { body: { displayName: "x".repeat(25) }, field: "displayName" },
      { body: { displayName: "Ana", settings: { budget: 1000 } }, field: "settings.budget" },
      { body: { displayName: "Ana", extra: true }, field: "extra" },
    ])("rejects $body, naming $field", async ({ body, field }) => {
      const response = await call(app, await newGuest(app), "POST", "/api/rooms", body);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("validation_failed");
      expect(response.json().error.message).toContain(field);
    });

    test("needs a guest token", async () => {
      const response = await call(app, null, "POST", "/api/rooms", { displayName: "Ana" });
      expect(response.statusCode).toBe(401);
    });

    test("returns 429 when one guest creates rooms too quickly", async () => {
      const guest = await newGuest(app);
      const statuses = [];
      for (let i = 0; i < 6; i++) {
        statuses.push(
          (await call(app, guest, "POST", "/api/rooms", { displayName: "Ana" })).statusCode,
        );
      }
      expect(statuses).toEqual([201, 201, 201, 201, 201, 429]);
      // Another guest isn't affected.
      expect(
        (await call(app, await newGuest(app), "POST", "/api/rooms", { displayName: "Ben" }))
          .statusCode,
      ).toBe(201);
    });

    test("returns 429 when one IP creates rooms too quickly, across guests", async () => {
      const statuses = [];
      for (let i = 0; i < 21; i++) {
        const guest = await newGuest(app);
        const response = await app.inject({
          method: "POST",
          url: "/api/rooms",
          remoteAddress: "10.9.9.9",
          headers: { authorization: `Bearer ${guest.token}` },
          payload: { displayName: "Ana" },
        });
        statuses.push(response.statusCode);
      }
      expect(statuses.slice(0, 20).every((status) => status === 201)).toBe(true);
      expect(statuses[20]).toBe(429);
    });
  });

  describe("GET /api/rooms/:code", () => {
    let owner: TestGuest;
    let room: RoomView;
    beforeAll(async () => {
      owner = await newGuest(app);
      room = await createRoom(app, owner, { displayName: "Ana" });
    });

    test("works without a token, and leaves out `you`", async () => {
      const response = await call(app, null, "GET", `/api/rooms/${room.code}`);
      expect(response.statusCode).toBe(200);
      const { you: _you, ...expected } = room;
      expect(response.json()).toEqual(expected);
    });

    test("accepts the code in lowercase", async () => {
      const response = await call(app, null, "GET", `/api/rooms/${room.code.toLowerCase()}`);
      expect(response.json<RoomView>().code).toBe(room.code);
    });

    test.each([
      { who: "the owner", you: { joined: true, isOwner: true } },
      { who: "a player", you: { joined: true, isOwner: false } },
      { who: "a stranger", you: { joined: false, isOwner: false } },
    ])("`you` is right for $who", async ({ who, you }) => {
      let guest = owner;
      if (who !== "the owner") guest = await newGuest(app);
      if (who === "a player")
        await join(app, guest, room.code, `Player ${guest.playerId.slice(-6)}`);
      const response = await call(app, guest, "GET", `/api/rooms/${room.code}`);
      expect(response.json<RoomView>().you).toEqual(you);
    });

    test("returns 401 for an invalid token, so the web app replaces it", async () => {
      const response = await app.inject({
        url: `/api/rooms/${room.code}`,
        headers: { authorization: "Bearer nope" },
      });
      expect(response.statusCode).toBe(401);
    });
  });

  describe("GET /api/me/rooms", () => {
    test("returns exactly the rooms the guest created or joined, most recent first", async () => {
      const me = await newGuest(app);
      const other = await newGuest(app);
      const mine = await createRoom(app, me, { displayName: "Me" });
      const theirs = await createRoom(app, other, { displayName: "Other" });
      await createRoom(app, other, { displayName: "Other" }); // not mine
      await join(app, me, theirs.code, "Me");

      const response = await call(app, me, "GET", "/api/me/rooms");
      expect(response.statusCode).toBe(200);
      expect(response.json<RoomSummary[]>()).toEqual([
        { code: theirs.code, status: "lobby", players: 2, maxPlayers: 4, isOwner: false },
        { code: mine.code, status: "lobby", players: 1, maxPlayers: 4, isOwner: true },
      ]);
    });

    test("is empty for a new guest", async () => {
      const response = await call(app, await newGuest(app), "GET", "/api/me/rooms");
      expect(response.json()).toEqual([]);
    });

    test("returns 401 without a token", async () => {
      expect((await call(app, null, "GET", "/api/me/rooms")).statusCode).toBe(401);
    });
  });

  describe("GET /api/lobbies", () => {
    // Its own database, so rooms from other tests don't show up.
    const lobbyDb = useTestDatabase();
    let lobbyApp: FastifyInstance;
    beforeAll(() => {
      lobbyApp = buildTestApp(lobbyDb.url);
    });
    afterAll(() => lobbyApp.close());

    test("lists only public rooms in the lobby with a free seat, newest first", async () => {
      const make = async (name: string, settings: object, players = 1, status = "lobby") => {
        const room = await createRoom(lobbyApp, await newGuest(lobbyApp), {
          displayName: name,
          settings,
        });
        for (let i = 1; i < players; i++) {
          await join(lobbyApp, await newGuest(lobbyApp), room.code, `${name} ${i}`);
        }
        if (status !== "lobby") {
          await lobbyDb.pool.query("update rooms set status = $2 where code = $1", [
            room.code,
            status,
          ]);
        }
        return room.code;
      };

      const cases = [
        { name: "public", code: await make("public", { visibility: "public" }), listed: true },
        { name: "private", code: await make("private", {}), listed: false },
        {
          name: "explicitly private",
          code: await make("private2", { visibility: "private" }),
          listed: false,
        },
        {
          name: "public, 3 players",
          code: await make("three", { visibility: "public" }, 3),
          listed: true,
        },
        {
          name: "public, full",
          code: await make("full", { visibility: "public" }, 4),
          listed: false,
        },
        {
          name: "public, drafting",
          code: await make("drafting", { visibility: "public" }, 2, "drafting"),
          listed: false,
        },
        {
          name: "public, voting",
          code: await make("voting", { visibility: "public" }, 2, "voting"),
          listed: false,
        },
        {
          name: "public, closed",
          code: await make("closed", { visibility: "public" }, 2, "closed"),
          listed: false,
        },
      ];

      const response = await call(lobbyApp, null, "GET", "/api/lobbies");
      expect(response.statusCode).toBe(200);
      const listed = response.json<RoomSummary[]>();
      // Newest first.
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

    test("lists at most 20", async () => {
      for (let i = 0; i < 21; i++) {
        await createRoom(lobbyApp, await newGuest(lobbyApp), {
          displayName: "Ana",
          settings: { visibility: "public" },
        });
      }
      const response = await call(lobbyApp, null, "GET", "/api/lobbies");
      expect(response.json()).toHaveLength(20);
    });
  });

  describe("joining", () => {
    test("adds the guest to the room", async () => {
      const owner = await newGuest(app);
      const room = await createRoom(app, owner, { displayName: "Ana" });
      const ben = await newGuest(app);

      const joined = await join(app, ben, room.code, "Ben");
      expect(joined.players).toEqual([
        { playerId: owner.playerId, displayName: "Ana", isOwner: true },
        { playerId: ben.playerId, displayName: "Ben", isOwner: false },
      ]);
      expect(joined.you).toEqual({ joined: true, isOwner: false });
    });

    test("is idempotent for a guest already in the room", async () => {
      const room = await createRoom(app, await newGuest(app), { displayName: "Ana" });
      const ben = await newGuest(app);
      const first = await join(app, ben, room.code, "Ben");

      // Even under another name, and after the draft has started.
      await setStatus(room.code, "drafting");
      const again = await call(app, ben, "POST", `/api/rooms/${room.code}/players`, {
        displayName: "Benjamin",
      });
      expect(again.statusCode).toBe(200);
      expect(again.json()).toEqual({ ...first, status: "drafting" });
    });
  });

  describe("leaving", () => {
    test("removes the guest from the room", async () => {
      const room = await createRoom(app, await newGuest(app), { displayName: "Ana" });
      const ben = await newGuest(app);
      await join(app, ben, room.code, "Ben");

      const response = await call(app, ben, "DELETE", `/api/rooms/${room.code}/players/me`);
      expect(response.statusCode).toBe(204);
      const after = await call(app, ben, "GET", `/api/rooms/${room.code}`);
      expect(after.json<RoomView>().players).toHaveLength(1);
      expect(after.json<RoomView>().you).toEqual({ joined: false, isOwner: false });
    });

    test("does nothing for a guest who isn't in the room", async () => {
      const room = await createRoom(app, await newGuest(app), { displayName: "Ana" });
      const response = await call(
        app,
        await newGuest(app),
        "DELETE",
        `/api/rooms/${room.code}/players/me`,
      );
      expect(response.statusCode).toBe(204);
    });
  });

  describe("settings", () => {
    let owner: TestGuest;
    let room: RoomView;
    beforeAll(async () => {
      owner = await newGuest(app);
      room = await createRoom(app, owner, { displayName: "Ana" });
    });

    test("a partial update keeps the other values", async () => {
      const response = await call(app, owner, "PATCH", `/api/rooms/${room.code}/settings`, {
        budget: 50,
        votingAudience: "link",
      });
      expect(response.statusCode).toBe(200);
      expect(response.json<RoomView>().settings).toEqual({
        ...room.settings,
        budget: 50,
        votingAudience: "link",
      });

      const second = await call(app, owner, "PATCH", `/api/rooms/${room.code}/settings`, {
        bidTimeoutSec: 20,
      });
      expect(second.json<RoomView>().settings).toEqual({
        ...room.settings,
        budget: 50,
        votingAudience: "link",
        bidTimeoutSec: 20,
      });
    });

    test.each([
      { patch: { budget: 4 }, field: "budget" },
      { patch: { budget: 501 }, field: "budget" },
      { patch: { openTimeoutSec: 61 }, field: "openTimeoutSec" },
      { patch: { bidTimeoutSec: 4 }, field: "bidTimeoutSec" },
      { patch: { votingWindowHours: 169 }, field: "votingWindowHours" },
      { patch: { votingAudience: "everyone" }, field: "votingAudience" },
      { patch: { visibility: "hidden" }, field: "visibility" },
      { patch: { theme: "sports" }, field: "theme" },
    ])("rejects $patch with 400, naming $field", async ({ patch, field }) => {
      const response = await call(app, owner, "PATCH", `/api/rooms/${room.code}/settings`, patch);
      expect(response.statusCode).toBe(400);
      expect(response.json().error).toMatchObject({ code: "validation_failed" });
      expect(response.json().error.message).toContain(field);
    });
  });

  describe("errors", () => {
    /** A room with an owner, a second player, and `extra` more players. */
    async function setup(extra = 0) {
      const owner = await newGuest(app);
      const room = await createRoom(app, owner, { displayName: "Ana" });
      const player = await newGuest(app);
      await join(app, player, room.code, "Ben");
      for (let i = 0; i < extra; i++) await join(app, await newGuest(app), room.code, `Extra ${i}`);
      return { owner, player, stranger: await newGuest(app), code: room.code };
    }

    type Setup = Awaited<ReturnType<typeof setup>>;

    test.each<{
      name: string;
      error: ErrorCode;
      extra?: number;
      status?: string;
      request: (s: Setup) => [TestGuest, "GET" | "POST" | "PATCH" | "DELETE", string, unknown?];
    }>([
      {
        name: "looking up an unknown code",
        error: "room_not_found",
        request: (s) => [s.stranger, "GET", "/api/rooms/ZZZZZZ"],
      },
      {
        name: "looking up a malformed code",
        error: "room_not_found",
        request: (s) => [s.stranger, "GET", "/api/rooms/nope"],
      },
      {
        name: "joining an unknown room",
        error: "room_not_found",
        request: (s) => [s.stranger, "POST", "/api/rooms/ZZZZZZ/players", { displayName: "Cal" }],
      },
      {
        name: "leaving an unknown room",
        error: "room_not_found",
        request: (s) => [s.player, "DELETE", "/api/rooms/ZZZZZZ/players/me"],
      },
      {
        name: "changing settings of an unknown room",
        error: "room_not_found",
        request: (s) => [s.owner, "PATCH", "/api/rooms/ZZZZZZ/settings", { budget: 40 }],
      },
      {
        name: "joining after the draft started",
        error: "room_locked",
        status: "drafting",
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: "Cal" },
        ],
      },
      {
        name: "joining during voting",
        error: "room_locked",
        status: "voting",
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: "Cal" },
        ],
      },
      {
        name: "leaving after the draft started",
        error: "room_locked",
        status: "drafting",
        request: (s) => [s.player, "DELETE", `/api/rooms/${s.code}/players/me`],
      },
      {
        name: "changing settings after the draft started",
        error: "room_locked",
        status: "drafting",
        request: (s) => [s.owner, "PATCH", `/api/rooms/${s.code}/settings`, { budget: 40 }],
      },
      {
        name: "joining a full room",
        error: "room_full",
        extra: 2,
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: "Cal" },
        ],
      },
      {
        name: "joining with a name that's taken",
        error: "name_taken",
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: "Ben" },
        ],
      },
      {
        name: "joining with a name that differs only in case",
        error: "name_taken",
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: "bEN" },
        ],
      },
      {
        name: "joining with a taken name after trimming",
        error: "name_taken",
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: "  Ana " },
        ],
      },
      {
        name: "a player changing settings",
        error: "not_owner",
        request: (s) => [s.player, "PATCH", `/api/rooms/${s.code}/settings`, { budget: 40 }],
      },
      {
        name: "a stranger changing settings",
        error: "not_owner",
        request: (s) => [s.stranger, "PATCH", `/api/rooms/${s.code}/settings`, { budget: 40 }],
      },
      {
        name: "the owner leaving",
        error: "owner_cannot_leave",
        request: (s) => [s.owner, "DELETE", `/api/rooms/${s.code}/players/me`],
      },
      {
        name: "joining with an empty name",
        error: "validation_failed",
        request: (s) => [s.stranger, "POST", `/api/rooms/${s.code}/players`, { displayName: " " }],
      },
      {
        name: "joining without a body",
        error: "validation_failed",
        request: (s) => [s.stranger, "POST", `/api/rooms/${s.code}/players`],
      },
    ])("$name → $error", async ({ error, extra, status, request }) => {
      const s = await setup(extra);
      if (status) await setStatus(s.code, status);
      const [guest, method, url, body] = request(s);

      const response = await call(app, guest, method, url, body);
      expect(response.statusCode).toBe(ERROR_STATUS[error]);
      expect(response.json()).toEqual({ error: { code: error, message: expect.any(String) } });
    });

    test.each([
      ["POST", "/api/rooms/ZZZZZZ/players"],
      ["DELETE", "/api/rooms/ZZZZZZ/players/me"],
      ["PATCH", "/api/rooms/ZZZZZZ/settings"],
    ] as const)("%s %s needs a token", async (method, url) => {
      expect((await call(app, null, method, url, {})).statusCode).toBe(401);
    });
  });
});
