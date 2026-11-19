import type { DraftSnapshot, RoomJoinAck } from "@draft/api";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { buildApp } from "../http/app.ts";
import type { Services } from "../services.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { buildTestApp, call, createRoom, join, newGuest, ready } from "../test/http.ts";
import { createTestServices, UNREACHABLE_DATABASE_URL } from "../test/services.ts";
import {
  client,
  connect,
  listen,
  next,
  record,
  settle,
  type ClientSocket,
} from "../test/socket.ts";

const ACK_TIMEOUT_MS = 2_000;

type App = ReturnType<typeof buildTestApp>;

/** Sends an event and waits for its acknowledgement. `payload` is anything, to test validation. */
function send(socket: ClientSocket, event: "room:join" | "room:start", payload: unknown) {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, payload as { code: string });
}

/** Joins a room's channel, failing the test if the server refuses. */
async function enter(socket: ClientSocket, code: string) {
  const ack = await send(socket, "room:join", { code });
  if (!ack.ok) throw new Error(`room:join ${code}: ${ack.code}`);
  return ack as Extract<RoomJoinAck, { ok: true }>;
}

describe("room server without a database", () => {
  let app: App;
  let url: string;
  let token: string;

  beforeAll(async () => {
    app = buildTestApp(UNREACHABLE_DATABASE_URL, {
      ALLOWED_ORIGIN_PATTERN: "^https://preview-[a-z]+\\.example\\.com$",
    });
    url = await listen(app);
    // Guest tokens are stateless, so this needs no database.
    token = (await newGuest(app)).token;
  });
  afterAll(() => app.close());

  test("a client with a valid token connects", async () => {
    const socket = await connect(url, token);
    expect(socket.connected).toBe(true);
  });

  test("a client on an origin matching ALLOWED_ORIGIN_PATTERN connects", async () => {
    const socket = await connect(url, token, { origin: "https://preview-abc.example.com" });
    expect(socket.connected).toBe(true);
  });

  test("the long-polling transport works too", async () => {
    const socket = await connect(url, token, { transport: "polling" });
    expect(socket.connected).toBe(true);
  });

  test.each([
    { name: "no token", auth: undefined },
    { name: "an empty token", auth: "" },
    { name: "a malformed token", auth: "not-a-jwt" },
    { name: "a token signed with another key", auth: "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ4In0.c2ln" },
  ])("$name gets connect_error: unauthorized", async ({ auth }) => {
    await expect(connect(url, auth)).rejects.toThrow("unauthorized");
  });

  test.each([
    { name: "a disallowed origin", origin: "https://evil.example.com" },
    { name: "no origin", origin: null },
  ])("$name is rejected, over WebSocket and long polling", async ({ origin }) => {
    await expect(connect(url, token, { origin })).rejects.toThrow();
    await expect(connect(url, token, { origin, transport: "polling" })).rejects.toThrow();
  });

  test.each([undefined, null, "K7MPQ2", {}, { code: "nope" }, { code: "K7MPQ2", extra: true }])(
    "a bad room:join payload %j gets validation_failed",
    async (payload) => {
      const socket = await connect(url, token);
      expect(await send(socket, "room:join", payload)).toEqual({
        ok: false,
        code: "validation_failed",
      });
    },
  );

  test("a bad room:start payload gets validation_failed", async () => {
    const socket = await connect(url, token);
    expect(await send(socket, "room:start", {})).toEqual({ ok: false, code: "validation_failed" });
  });

  test.each(["draft:setOffer", "draft:open", "draft:bid"] as const)(
    "%s validates its payload, and fails until the drafts are recovered",
    async (event) => {
      const socket = await connect(url, token);
      const sendAction = (payload: unknown) =>
        socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, payload as never);
      for (const payload of [
        {},
        { amount: 1 },
        { code: "K7MPQ2", amount: -1 },
        { code: "K7MPQ2", amount: 1.5 },
      ]) {
        expect(await sendAction(payload)).toEqual({ ok: false, code: "validation_failed" });
      }
      // Without the database the drafts can't be picked back up, so whether
      // this one is running isn't known yet.
      expect(await sendAction({ code: "K7MPQ2", amount: 1 })).toEqual({
        ok: false,
        code: "internal_error",
      });
    },
  );

  test("an unexpected failure is acknowledged with internal_error, and the socket stays up", async () => {
    // The database is unreachable.
    const socket = await connect(url, token);
    expect(await send(socket, "room:join", { code: "K7MPQ2" })).toEqual({
      ok: false,
      code: "internal_error",
    });
    expect(socket.connected).toBe(true);
  });

  test("an event without an acknowledgement is ignored", async () => {
    const socket = await connect(url, token);
    socket.emit("room:join", { code: "K7MPQ2" }, undefined as never);
    await settle();
    expect(socket.connected).toBe(true);
  });

  test("closing the app disconnects its sockets", async () => {
    const other = buildTestApp(UNREACHABLE_DATABASE_URL);
    const socket = await connect(await listen(other), token);
    const disconnected = new Promise((resolve) => socket.once("disconnect", resolve));
    await other.close();
    await disconnected;
  });
});

describeWithDatabase("room server", () => {
  const db = useTestDatabase();
  let app: App;
  let services: Services;
  let url: string;

  beforeAll(async () => {
    // Built by hand rather than with buildTestApp, to look at the live rooms.
    services = createTestServices(db.url, {}, { catalog: testCatalog() });
    app = buildApp(services);
    app.addHook("onClose", () => services.close());
    url = await listen(app);
  });
  afterAll(() => app.close());

  /** A room with Ana as owner and Ben as player, each connected and in the room's channel. */
  async function lobby() {
    const ana = await newGuest(app);
    const ben = await newGuest(app);
    const { code } = await createRoom(app, ana, { displayName: "Ana" });
    await join(app, ben, code, "Ben");
    await ready(app, ben, code);
    const anaSocket = await connect(url, ana.token);
    const benSocket = await connect(url, ben.token);
    await enter(anaSocket, code);
    await enter(benSocket, code);
    return { ana, ben, code, anaSocket, benSocket };
  }

  describe("room:join", () => {
    test("acknowledges players with the room, no draft, and who's connected", async () => {
      const ana = await newGuest(app);
      const room = await createRoom(app, ana, { displayName: "Ana" });
      const socket = await connect(url, ana.token);

      expect(await send(socket, "room:join", { code: room.code.toLowerCase() })).toEqual({
        ok: true,
        room,
        draft: null,
        connectedPlayerIds: [ana.playerId],
      });
    });

    test("fails with not_a_player for someone not in the room", async () => {
      const ana = await newGuest(app);
      const stranger = await newGuest(app);
      const { code } = await createRoom(app, ana);
      const socket = await connect(url, stranger.token);
      const events = record(socket);

      expect(await send(socket, "room:join", { code })).toEqual({
        ok: false,
        code: "not_a_player",
      });
      // Not subscribed: lobby changes don't reach them.
      await join(app, await newGuest(app), code, "Cal");
      await settle();
      expect(events.received).toEqual([]);
    });

    test("fails with room_not_found for an unknown code", async () => {
      const socket = await connect(url, (await newGuest(app)).token);
      expect(await send(socket, "room:join", { code: "ZZZZZZ" })).toEqual({
        ok: false,
        code: "room_not_found",
      });
    });
  });

  describe("room:updated", () => {
    test("joins and leaves over HTTP reach the room's sockets, and only that room's", async () => {
      const { code, anaSocket, benSocket } = await lobby();
      const elsewhere = await newGuest(app);
      const otherRoom = await createRoom(app, elsewhere, { displayName: "Zed" });
      const otherSocket = await connect(url, elsewhere.token);
      await enter(otherSocket, otherRoom.code);
      const other = record(otherSocket);

      const cal = await newGuest(app);
      const updated = [next(anaSocket, "room:updated"), next(benSocket, "room:updated")];
      await join(app, cal, code, "Cal");
      for (const { room } of await Promise.all(updated)) {
        expect(room.code).toBe(code);
        expect(room.players.map((p) => p.displayName)).toEqual(["Ana", "Ben", "Cal"]);
        expect(room).not.toHaveProperty("you");
      }

      const afterLeave = next(anaSocket, "room:updated");
      await call(app, cal, "DELETE", `/api/rooms/${code}/players/me`);
      expect((await afterLeave).room.players.map((p) => p.displayName)).toEqual(["Ana", "Ben"]);

      await settle();
      expect(other.received).toEqual([]);
    });

    test("settings changes reach the room's sockets", async () => {
      const { ana, code, benSocket } = await lobby();
      const updated = next(benSocket, "room:updated");
      await call(app, ana, "PATCH", `/api/rooms/${code}/settings`, { budget: 77 });
      expect((await updated).room.settings.budget).toBe(77);
    });

    test("a player who leaves gets that update, then no more, and drops out of presence", async () => {
      const { ana, ben, code, anaSocket, benSocket } = await lobby();
      const benEvents = record(benSocket);

      const presence = next(anaSocket, "presence");
      const left = next(benSocket, "room:updated");
      await call(app, ben, "DELETE", `/api/rooms/${code}/players/me`);
      expect((await left).room.players.map((p) => p.displayName)).toEqual(["Ana"]);
      expect(await presence).toEqual({ code, connectedPlayerIds: [ana.playerId] });

      await call(app, ana, "PATCH", `/api/rooms/${code}/settings`, { budget: 40 });
      await settle();
      expect(benEvents.of("room:updated")).toHaveLength(1);
      expect(benEvents.of("presence")).toEqual([]);
    });
  });

  describe("room:deleted", () => {
    test("deleting the room tells everyone in it once, then nothing more", async () => {
      const { ana, code, anaSocket, benSocket } = await lobby();
      const anaEvents = record(anaSocket);
      const benEvents = record(benSocket);

      const deleted = [next(anaSocket, "room:deleted"), next(benSocket, "room:deleted")];
      expect((await call(app, ana, "DELETE", `/api/rooms/${code}`)).statusCode).toBe(204);
      expect(await Promise.all(deleted)).toEqual([{ code }, { code }]);

      await settle();
      for (const events of [anaEvents, benEvents]) {
        expect(events.received.map((r) => r.event)).toEqual(["room:deleted"]);
      }
      expect(await send(benSocket, "room:join", { code })).toEqual({
        ok: false,
        code: "room_not_found",
      });
    });
  });

  describe("cancelling a draft", () => {
    test("the owner deletes a drafting room: it stops, and everyone is told once", async () => {
      const { ana, ben, code, anaSocket, benSocket } = await lobby();
      expect(await send(anaSocket, "room:start", { code })).toEqual({ ok: true });
      await settle();
      const live = services.liveRooms.get(code)!;
      const opener = live.state.lot!.openerId;
      const openerSocket = opener === ana.playerId ? anaSocket : benSocket;
      const benEvents = record(benSocket);

      const deleted = [next(anaSocket, "room:deleted"), next(benSocket, "room:deleted")];
      expect((await call(app, ana, "DELETE", `/api/rooms/${code}`)).statusCode).toBe(204);
      expect(await Promise.all(deleted)).toEqual([{ code }, { code }]);
      expect(services.liveRooms.has(code)).toBe(false);
      const open = openerSocket
        .timeout(ACK_TIMEOUT_MS)
        .emitWithAck("draft:open", { code, amount: 1 });
      expect(await open).toEqual({
        ok: false,
        code: "draft_not_running",
      });

      await settle();
      expect(benEvents.received.map((r) => r.event)).toEqual(["room:deleted"]);
      const { rows } = await db.pool.query("select 1 from rooms where code = $1", [code]);
      expect(rows).toEqual([]);
      expect((await call(app, ben, "GET", `/api/rooms/${code}`)).statusCode).toBe(404);
    });

    test("another player can't, and the draft carries on", async () => {
      const { ben, code, anaSocket } = await lobby();
      await send(anaSocket, "room:start", { code });

      const response = await call(app, ben, "DELETE", `/api/rooms/${code}`);
      expect(response.statusCode).toBe(403);
      expect(response.json().error).toMatchObject({ code: "not_owner" });
      const live = services.liveRooms.get(code)!;
      const opener = live.state.lot!.openerId;
      expect(await live.act({ type: "open", playerId: opener, amount: 1 })).toEqual({ ok: true });
    });

    test("the owner can delete a drafting room the server lost track of", async () => {
      const { ana, code, anaSocket } = await lobby();
      await send(anaSocket, "room:start", { code });
      // As after a restart: the room says drafting, but nothing runs it.
      await services.liveRooms.get(code)!.close();
      services.liveRooms.delete(code);

      expect((await call(app, ana, "DELETE", `/api/rooms/${code}`)).statusCode).toBe(204);
      expect((await call(app, ana, "GET", `/api/rooms/${code}`)).statusCode).toBe(404);
    });
  });

  describe("presence", () => {
    test("counts tabs per player: only the first and the last change it", async () => {
      const ana = await newGuest(app);
      const ben = await newGuest(app);
      const { code } = await createRoom(app, ana, { displayName: "Ana" });
      await join(app, ben, code, "Ben");

      const anaTab1 = await connect(url, ana.token);
      const anaEvents = record(anaTab1);
      expect((await enter(anaTab1, code)).connectedPlayerIds).toEqual([ana.playerId]);

      const benTab1 = await connect(url, ben.token);
      const benJoined = next(anaTab1, "presence");
      expect((await enter(benTab1, code)).connectedPlayerIds).toEqual([ana.playerId, ben.playerId]);
      expect(await benJoined).toEqual({ code, connectedPlayerIds: [ana.playerId, ben.playerId] });

      // A second tab, and joining the same room twice from one tab, announce nothing.
      const benTab2 = await connect(url, ben.token);
      expect((await enter(benTab2, code)).connectedPlayerIds).toEqual([ana.playerId, ben.playerId]);
      await enter(benTab2, code);
      benTab2.disconnect();
      await settle();
      expect(anaEvents.of("presence")).toHaveLength(2);

      // Closing the last tab does.
      const benLeft = next(anaTab1, "presence");
      benTab1.disconnect();
      expect(await benLeft).toEqual({ code, connectedPlayerIds: [ana.playerId] });
    });
  });

  describe("room:start", () => {
    test.each<{
      name: string;
      code: string;
      who: "ana" | "ben";
      setup?: "alone" | "started" | "unready";
    }>([
      { name: "another player", code: "not_owner", who: "ben" },
      {
        name: "an owner alone in the room",
        code: "not_enough_players",
        who: "ana",
        setup: "alone",
      },
      { name: "a draft that already started", code: "room_locked", who: "ana", setup: "started" },
      { name: "a player who isn't ready", code: "players_not_ready", who: "ana", setup: "unready" },
    ])("fails with $code for $name", async ({ code: error, who, setup }) => {
      const ana = await newGuest(app);
      const ben = await newGuest(app);
      const { code } = await createRoom(app, ana, { displayName: "Ana" });
      if (setup !== "alone") {
        await join(app, ben, code, "Ben");
        if (setup !== "unready") await ready(app, ben, code);
      }
      const anaSocket = await connect(url, ana.token);
      if (setup === "started")
        expect(await send(anaSocket, "room:start", { code })).toEqual({ ok: true });

      const socket = who === "ana" ? anaSocket : await connect(url, ben.token);
      expect(await send(socket, "room:start", { code })).toEqual({ ok: false, code: error });
    });

    test("fails with pool_too_small when the catalog can't cover the players", async () => {
      const small = buildTestApp(db.url, {}, { catalog: testCatalog(19) });
      try {
        const smallUrl = await listen(small);
        const ana = await newGuest(small);
        const { code } = await createRoom(small, ana, { displayName: "Ana" });
        const ben = await newGuest(small);
        await join(small, ben, code, "Ben");
        await ready(small, ben, code);
        const socket = await connect(smallUrl, ana.token);
        expect(await send(socket, "room:start", { code })).toEqual({
          ok: false,
          code: "pool_too_small",
        });
      } finally {
        await small.close();
      }
    });

    test("fails with room_not_found for an unknown code", async () => {
      const socket = await connect(url, (await newGuest(app)).token);
      expect(await send(socket, "room:start", { code: "ZZZZZZ" })).toEqual({
        ok: false,
        code: "room_not_found",
      });
    });

    test("starts the draft and sends draft:started to every connected player", async () => {
      const { ana, ben, code, anaSocket, benSocket } = await lobby();
      const benTab2 = await connect(url, ben.token);
      await enter(benTab2, code);
      const started = [anaSocket, benSocket, benTab2].map((s) => next(s, "draft:started"));

      expect(await send(anaSocket, "room:start", { code })).toEqual({ ok: true });
      const [forAna, forBen, forBenTab2] = await Promise.all(started);

      for (const { room, draft } of [forAna!, forBen!, forBenTab2!]) {
        expect(room).toMatchObject({ code, status: "drafting" });
        expect(draft.version).toBe(1);
        expect(draft.view.code).toBe(code);
        expect(draft.view.order.sort()).toEqual([ana.playerId, ben.playerId].sort());
        expect(Object.keys(draft.artists)).toHaveLength(40);
        expect(draft.artists["artist-1"]).toEqual({ name: "Artist 1", tier: 1 });
        expect(draft.serverNow).toEqual(expect.any(Number));
        expectNoSecrets(draft);
      }

      // Only the opener sees the offer field.
      const opener = forAna!.draft.view.lot!.openerId;
      const [openerView, otherView] =
        opener === ana.playerId ? [forAna!, forBen!] : [forBen!, forAna!];
      expect(openerView.draft.view.lot!.offerField).toBe(0);
      expect(otherView.draft.view.lot).not.toHaveProperty("offerField");

      // The live room holds the saved state.
      const live = services.liveRooms.get(code)!;
      expect(live.version).toBe(1);
      const { rows } = await db.pool.query(
        "select s.version, s.state from room_state s join rooms r on r.id = s.room_id where r.code = $1",
        [code],
      );
      expect(rows).toEqual([{ version: 1, state: live.state }]);
    });

    test("two simultaneous starts start the draft exactly once", async () => {
      const { code, anaSocket, benSocket } = await lobby();
      const benEvents = record(benSocket);
      const acks = await Promise.all([
        send(anaSocket, "room:start", { code }),
        send(anaSocket, "room:start", { code }),
      ]);
      expect(acks.map((a) => (a.ok ? "ok" : a.code)).sort()).toEqual(["ok", "room_locked"]);
      await settle();
      expect(benEvents.of("draft:started")).toHaveLength(1);
    });

    test("joining after the start returns the live draft", async () => {
      const { ben, code, anaSocket } = await lobby();
      await send(anaSocket, "room:start", { code });

      const later = await connect(url, ben.token);
      const ack = await enter(later, code);
      expect(ack.room.status).toBe("drafting");
      expect(ack.draft).toMatchObject({ version: 1, view: { code } });
      expect(Object.keys(ack.draft!.artists)).toHaveLength(40);
      expectNoSecrets(ack.draft!);
    });

    test("disconnecting doesn't stop the draft", async () => {
      const { code, anaSocket, benSocket } = await lobby();
      await send(anaSocket, "room:start", { code });
      const presence = next(anaSocket, "presence");
      benSocket.disconnect();
      await presence;
      expect(services.liveRooms.has(code)).toBe(true);
    });
  });

  test("a client that connects before joining gets nothing until it joins", async () => {
    const { ana, code } = await lobby();
    const socket = client(url, ana.token);
    const events = record(socket);
    socket.connect();
    await call(app, ana, "PATCH", `/api/rooms/${code}/settings`, { budget: 41 });
    await settle();
    expect(events.received).toEqual([]);
  });
});

/** A snapshot must never let a client predict the next artist. */
function expectNoSecrets({ view }: DraftSnapshot) {
  expect(view).not.toHaveProperty("rngState");
  expect(view).not.toHaveProperty("pool");
  expect(view).not.toHaveProperty("artists");
}
