import {
  ERROR_STATUS,
  type ErrorCode,
  type RoomStatus,
  type RoomSummary,
  type RoomView,
} from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ERROR_MESSAGES } from "../errors.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { buildTestApp, call, createRoom, join, newGuest, type TestGuest } from "../../test/http.ts";
import { setRoomStatus } from "../../test/rooms.ts";

describeWithDatabase("room routes", () => {
  const db = useTestDatabase();
  let app: FastifyInstance;

  beforeAll(() => {
    app = buildTestApp(db.url);
  });
  afterAll(() => app.close());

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
          maxPlayers: 4,
          budget: 30,
          openTimeoutSec: 13,
          bidTimeoutSec: 10,
          skipsPerPlayer: 3,
          tierOrder: "bottomUp",
          votingAudience: "players",
          votingWindowHours: 24,
          visibility: "private",
          display: false,
          genres: [],
          decades: [],
        },
        players: [
          {
            playerId: owner.playerId,
            displayName: "Ana",
            color: "blue",
            isOwner: true,
            ready: true,
          },
        ],
        maxPlayers: 4,
        createdAt: expect.any(String),
        you: { playerId: owner.playerId, joined: true, isOwner: true },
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
      { body: { displayName: "" }, field: "displayName" },
      { body: { displayName: "x".repeat(13) }, field: "displayName" },
      { body: { displayName: "Ana", settings: { budget: 1000 } }, field: "settings.budget" },
      { body: { displayName: "Ana", extra: true }, field: "extra" },
    ])("rejects $body, naming $field", async ({ body, field }) => {
      const response = await call(app, await newGuest(app), "POST", "/api/rooms", body);
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("validation_failed");
      expect(response.json().error.message).toContain(field);
    });

    test("without a name, creates a room its creator hosts from the shared display", async () => {
      const host = await newGuest(app);
      const room = await createRoom(app, host, {});
      expect(room.players).toEqual([]);
      expect(room.settings.display).toBe(true);
      expect(room.you).toEqual({ playerId: host.playerId, joined: false, isOwner: true });
    });

    test("needs a guest token", async () => {
      const response = await call(app, null, "POST", "/api/rooms", { displayName: "Ana" });
      expect(response.statusCode).toBe(401);
    });

    test("returns 409 when the guest already owns an open room", async () => {
      const guest = await newGuest(app);
      await createRoom(app, guest, { displayName: "Ana" });

      const response = await call(app, guest, "POST", "/api/rooms", { displayName: "Ana" });
      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({
        error: { code: "already_in_room", message: ERROR_MESSAGES.already_in_room },
      });
    });

    test("returns 429 when one guest creates rooms too quickly", async () => {
      const guest = await newGuest(app);
      const statuses = [];
      // Deleting each room in between, as only one can be open at a time.
      for (let i = 0; i < 6; i++) {
        const response = await call(app, guest, "POST", "/api/rooms", { displayName: "Ana" });
        statuses.push(response.statusCode);
        if (response.statusCode === 201) {
          await call(app, guest, "DELETE", `/api/rooms/${response.json<RoomView>().code}`);
        }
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

    test("includes `you` when the request carries a token", async () => {
      const response = await call(app, owner, "GET", `/api/rooms/${room.code}`);
      expect(response.json<RoomView>().you).toEqual({
        playerId: owner.playerId,
        joined: true,
        isOwner: true,
      });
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
    test("returns the guest's rooms", async () => {
      const me = await newGuest(app);
      const mine = await createRoom(app, me, { displayName: "Me" });
      const response = await call(app, me, "GET", "/api/me/rooms");
      expect(response.statusCode).toBe(200);
      expect(response.json<RoomSummary[]>()).toEqual([
        { code: mine.code, status: "lobby", players: 1, maxPlayers: 4, isOwner: true },
      ]);
    });

    test("returns 401 without a token", async () => {
      expect((await call(app, null, "GET", "/api/me/rooms")).statusCode).toBe(401);
    });
  });

  describe("GET /api/lobbies", () => {
    test("lists public lobbies, without a token", async () => {
      const room = await createRoom(app, await newGuest(app), {
        displayName: "Ana",
        settings: { visibility: "public" },
      });
      const response = await call(app, null, "GET", "/api/lobbies");
      expect(response.statusCode).toBe(200);
      expect(response.json<RoomSummary[]>()).toContainEqual({
        code: room.code,
        status: "lobby",
        players: 1,
        maxPlayers: 4,
      });
    });
  });

  describe("joining", () => {
    test("adds the guest to the room", async () => {
      const owner = await newGuest(app);
      const room = await createRoom(app, owner, { displayName: "Ana" });
      const ben = await newGuest(app);

      const joined = await join(app, ben, room.code, "Ben");
      expect(joined.players).toEqual([
        {
          playerId: owner.playerId,
          displayName: "Ana",
          color: "blue",
          isOwner: true,
          ready: true,
        },
        {
          playerId: ben.playerId,
          displayName: "Ben",
          color: "orange",
          isOwner: false,
          ready: false,
        },
      ]);
      expect(joined.you).toEqual({ playerId: ben.playerId, joined: true, isOwner: false });
    });
  });

  describe("ready", () => {
    test("a player says they're ready, and takes it back", async () => {
      const room = await createRoom(app, await newGuest(app), { displayName: "Ana" });
      const ben = await newGuest(app);
      await join(app, ben, room.code, "Ben");
      const url = `/api/rooms/${room.code}/players/me`;

      const readied = await call(app, ben, "PATCH", url, { ready: true });
      expect(readied.statusCode).toBe(200);
      expect(readied.json<RoomView>().players[1]).toMatchObject({
        displayName: "Ben",
        ready: true,
      });

      const unreadied = await call(app, ben, "PATCH", url, { ready: false });
      expect(unreadied.json<RoomView>().players[1]?.ready).toBe(false);
    });
  });

  describe("colors", () => {
    test("creating and joining take the color asked for", async () => {
      const room = await createRoom(app, await newGuest(app), {
        displayName: "Ana",
        color: "teal",
      });
      const response = await call(
        app,
        await newGuest(app),
        "POST",
        `/api/rooms/${room.code}/players`,
        {
          displayName: "Ben",
          color: "pink",
        },
      );
      expect(response.json<RoomView>().players.map((p) => p.color)).toEqual(["teal", "pink"]);
    });

    test("a player changes their color", async () => {
      const room = await createRoom(app, await newGuest(app), { displayName: "Ana" });
      const ben = await newGuest(app);
      await join(app, ben, room.code, "Ben");

      const response = await call(app, ben, "PATCH", `/api/rooms/${room.code}/players/me`, {
        color: "yellow",
      });
      expect(response.statusCode).toBe(200);
      expect(response.json<RoomView>().players[1]).toMatchObject({
        displayName: "Ben",
        color: "yellow",
      });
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
      expect(after.json<RoomView>().you).toEqual({
        playerId: ben.playerId,
        joined: false,
        isOwner: false,
      });
    });
  });

  describe("deleting", () => {
    test("the owner deletes the room, and its code stops working", async () => {
      const owner = await newGuest(app);
      const room = await createRoom(app, owner, { displayName: "Ana" });

      const response = await call(app, owner, "DELETE", `/api/rooms/${room.code}`);
      expect(response.statusCode).toBe(204);
      expect((await call(app, owner, "GET", `/api/rooms/${room.code}`)).statusCode).toBe(404);
    });
  });

  describe("settings", () => {
    let owner: TestGuest;
    let room: RoomView;
    beforeAll(async () => {
      owner = await newGuest(app);
      room = await createRoom(app, owner, { displayName: "Ana" });
    });

    test("returns the room with the new settings", async () => {
      const response = await call(app, owner, "PATCH", `/api/rooms/${room.code}/settings`, {
        budget: 50,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json<RoomView>().settings).toEqual({ ...room.settings, budget: 50 });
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

  describe("rate limits", () => {
    /** Calls `n` times as `guest` and returns the statuses. */
    async function burst(
      guest: TestGuest,
      n: number,
      method: "PATCH" | "POST" | "DELETE",
      url: string,
      body?: object,
    ) {
      const statuses: number[] = [];
      for (let i = 0; i < n; i++)
        statuses.push((await call(app, guest, method, url, body)).statusCode);
      return statuses;
    }

    test("limits one player's joins, and leaves other players alone", async () => {
      const owner = await newGuest(app);
      const { code } = await createRoom(app, owner);
      const guest = await newGuest(app);
      const statuses = await burst(guest, 11, "POST", `/api/rooms/${code}/players`, {
        displayName: "Ben",
      });
      expect(statuses.slice(0, 10)).not.toContain(429);
      expect(statuses[10]).toBe(429);
      const other = await newGuest(app);
      expect(
        (await call(app, other, "POST", `/api/rooms/${code}/players`, { displayName: "Cy" }))
          .statusCode,
      ).toBe(200);
    });

    test("limits one player's leaves", async () => {
      const guest = await newGuest(app);
      const statuses = await burst(guest, 11, "DELETE", "/api/rooms/ZZZZZZ/players/me");
      expect(statuses.slice(0, 10)).toEqual(Array(10).fill(404));
      expect(statuses[10]).toBe(429);
    });

    test("limits one player's deletes", async () => {
      const guest = await newGuest(app);
      const statuses = await burst(guest, 11, "DELETE", "/api/rooms/ZZZZZZ");
      expect(statuses[10]).toBe(429);
    });

    test("lets an owner toggle settings quickly, then limits them", async () => {
      const owner = await newGuest(app);
      const { code } = await createRoom(app, owner);
      const statuses = await burst(owner, 61, "PATCH", `/api/rooms/${code}/settings`, {
        budget: 40,
      });
      expect(statuses.slice(0, 60)).toEqual(Array(60).fill(200));
      expect(statuses[60]).toBe(429);
    });

    test("limits ready and color changes per player", async () => {
      const owner = await newGuest(app);
      const { code } = await createRoom(app, owner);
      const statuses = await burst(owner, 61, "PATCH", `/api/rooms/${code}/players/me`, {
        ready: true,
      });
      expect(statuses.slice(0, 60)).toEqual(Array(60).fill(200));
      expect(statuses[60]).toBe(429);
    });

    test("limits writes per IP, across players", async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 241; i++) {
        const guest = await newGuest(app);
        const response = await app.inject({
          method: "PATCH",
          url: "/api/rooms/ZZZZZZ/settings",
          remoteAddress: "10.9.9.10",
          headers: { authorization: `Bearer ${guest.token}` },
          payload: { budget: 40 },
        });
        statuses.push(response.statusCode);
      }
      expect(statuses.slice(0, 240)).not.toContain(429);
      expect(statuses[240]).toBe(429);
    });

    test("limits reads per IP, loosely enough for a room's polling", async () => {
      const guest = await newGuest(app);
      const poll = async (url: string, n: number) => {
        const statuses: number[] = [];
        for (let i = 0; i < n; i++) {
          statuses.push(
            (
              await app.inject({
                method: "GET",
                url,
                remoteAddress: guest.ip,
                headers: { authorization: `Bearer ${guest.token}` },
              })
            ).statusCode,
          );
        }
        return statuses;
      };
      const room = await poll("/api/rooms/ZZZZZZ", 601);
      expect(room.slice(0, 600)).toEqual(Array(600).fill(404));
      expect(room[600]).toBe(429);
      const mine = await poll("/api/me/rooms", 121);
      expect(mine.slice(0, 120)).toEqual(Array(120).fill(200));
      expect(mine[120]).toBe(429);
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
      status?: RoomStatus;
      request: (s: Setup) => [TestGuest, "GET" | "POST" | "PATCH" | "DELETE", string, unknown?];
    }>([
      // Each route reads the code from the URL; an unknown or malformed one is room_not_found.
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
      // One case for each other lobby rule; the service tests cover when each applies.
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
        name: "setting the player limit below how many are in",
        error: "too_many_players",
        extra: 1,
        request: (s) => [s.owner, "PATCH", `/api/rooms/${s.code}/settings`, { maxPlayers: 2 }],
      },
      {
        name: "picking a genre that isn't on the list",
        error: "validation_failed",
        request: (s) => [s.owner, "PATCH", `/api/rooms/${s.code}/settings`, { genres: ["polka"] }],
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
        // The request schema trims names before the service compares them.
        name: "joining with a taken name after trimming",
        error: "name_taken",
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: " Ana " },
        ],
      },
      {
        name: "a player deleting the room",
        error: "not_owner",
        request: (s) => [s.player, "DELETE", `/api/rooms/${s.code}`],
      },
      {
        name: "deleting an unknown room",
        error: "room_not_found",
        request: (s) => [s.owner, "DELETE", "/api/rooms/ZZZZZZ"],
      },
      {
        name: "a player changing settings",
        error: "not_owner",
        request: (s) => [s.player, "PATCH", `/api/rooms/${s.code}/settings`, { budget: 40 }],
      },
      {
        name: "the owner leaving",
        error: "owner_cannot_leave",
        request: (s) => [s.owner, "DELETE", `/api/rooms/${s.code}/players/me`],
      },
      {
        name: "someone not in the room saying they're ready",
        error: "not_a_player",
        request: (s) => [s.stranger, "PATCH", `/api/rooms/${s.code}/players/me`, { ready: true }],
      },
      {
        name: "changing yourself without saying what",
        error: "validation_failed",
        request: (s) => [s.player, "PATCH", `/api/rooms/${s.code}/players/me`, {}],
      },
      {
        name: "picking a color someone has",
        error: "color_taken",
        // The owner joined first, so has the first color.
        request: (s) => [s.player, "PATCH", `/api/rooms/${s.code}/players/me`, { color: "blue" }],
      },
      {
        name: "picking a color that isn't in the palette",
        error: "validation_failed",
        request: (s) => [s.player, "PATCH", `/api/rooms/${s.code}/players/me`, { color: "beige" }],
      },
      {
        name: "joining with a color that isn't in the palette",
        error: "validation_failed",
        request: (s) => [
          s.stranger,
          "POST",
          `/api/rooms/${s.code}/players`,
          { displayName: "Cal", color: "#ff0000" },
        ],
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
      if (status) await setRoomStatus(db.pool, s.code, status);
      const [guest, method, url, body] = request(s);

      const response = await call(app, guest, method, url, body);
      expect(response.statusCode).toBe(ERROR_STATUS[error]);
      // A validation failure's message names the bad field instead.
      const message = error === "validation_failed" ? expect.any(String) : ERROR_MESSAGES[error];
      expect(response.json()).toEqual({ error: { code: error, message } });
    });

    test.each([
      ["POST", "/api/rooms/ZZZZZZ/players"],
      ["DELETE", "/api/rooms/ZZZZZZ/players/me"],
      ["DELETE", "/api/rooms/ZZZZZZ"],
      ["PATCH", "/api/rooms/ZZZZZZ/settings"],
    ] as const)("%s %s needs a token", async (method, url) => {
      expect((await call(app, null, method, url, {})).statusCode).toBe(401);
    });
  });
});
