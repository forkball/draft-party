import type { VotingWatchAck } from "@draft/api";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { buildApp } from "../http/app.ts";
import type { Services } from "../services.ts";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { call, createRoom, join, newGuest, type TestGuest } from "../test/http.ts";
import { createTestServices } from "../test/services.ts";
import { connect, listen, next, record, settle, type ClientSocket } from "../test/socket.ts";
import { finishDraft } from "../test/voting.ts";

const ACK_TIMEOUT_MS = 2_000;
const HOUR = 3_600_000;
const DONE = Date.parse("2026-11-18T12:00:00Z");

/** Sends `voting:watch`. `payload` is anything, to test validation. */
function watch(socket: ClientSocket, payload: unknown): Promise<VotingWatchAck> {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck("voting:watch", payload as { code: string });
}

describeWithDatabase("watching a vote over sockets", () => {
  const db = useTestDatabase();
  let now: number;
  let services: Services;
  let app: ReturnType<typeof buildApp>;
  let url: string;

  beforeAll(async () => {
    services = createTestServices(db.url, {}, { clock: () => now, catalog: testCatalog() });
    app = buildApp(services);
    app.addHook("onClose", () => services.close());
    url = await listen(app);
  });
  afterAll(() => app.close());
  beforeEach(() => {
    now = DONE + HOUR;
  });

  /** A room in the lobby: Ana owns it, and Ben and Cal joined. */
  async function lobby() {
    const [ana, ben, cal] = await Promise.all([newGuest(app), newGuest(app), newGuest(app)]);
    const { code } = await createRoom(app, ana!, {
      displayName: "Ana",
      settings: { votingAudience: "link" },
    });
    await join(app, ben!, code, "Ben");
    await join(app, cal!, code, "Cal");
    return { code, ana: ana!, ben: ben!, cal: cal! };
  }

  /** A finished 3-player draft, open to anyone with the link. */
  async function voting() {
    const room = await lobby();
    await finishDraft(db.pool, services.rooms, {
      code: room.code,
      ownerId: room.ana.playerId,
      spent: { [room.ana.playerId]: 20, [room.ben.playerId]: 15, [room.cal.playerId]: 10 },
      completedAt: DONE,
    });
    return room;
  }

  async function watching(guest: TestGuest, code: string) {
    const socket = await connect(url, guest.token);
    expect(await watch(socket, { code: code.toLowerCase() })).toEqual({ ok: true });
    return socket;
  }

  test("a player, and an outsider with the link, hear about each ballot as it's cast", async () => {
    const { code, ana, ben, cal } = await voting();
    const player = await watching(ana, code);
    const outsider = await watching(await newGuest(app), code);

    const heard = [next(player, "voting:changed"), next(outsider, "voting:changed")];
    const cast = await call(app, ben, "POST", `/api/rooms/${code}/ballot`, {
      ranking: [cal.playerId, ana.playerId],
    });
    expect(cast.statusCode).toBe(201);
    // Only that something changed: each client reads what it may see over HTTP.
    expect(await Promise.all(heard)).toEqual([{ code }, { code }]);
  });

  test("abstaining, changing voting and closing it are announced too", async () => {
    const { code, ana, cal } = await voting();
    const socket = await watching(await newGuest(app), code);

    let heard = next(socket, "voting:changed");
    await call(app, cal, "POST", `/api/rooms/${code}/abstention`);
    expect(await heard).toEqual({ code });

    heard = next(socket, "voting:changed");
    await call(app, ana, "PATCH", `/api/rooms/${code}/voting`, { windowHours: 48 });
    expect(await heard).toEqual({ code });

    heard = next(socket, "voting:changed");
    await call(app, ana, "POST", `/api/rooms/${code}/voting/close`);
    expect(await heard).toEqual({ code });
  });

  test("a refused ballot, and other rooms' votes, aren't announced", async () => {
    const { code, ana, ben } = await voting();
    const other = await voting();
    const socket = await watching(ana, code);
    const events = record(socket);

    // Ana can't rank her own lineup.
    const refused = await call(app, ana, "POST", `/api/rooms/${code}/ballot`, {
      ranking: [ana.playerId, ben.playerId],
    });
    expect(refused.statusCode).toBe(400);
    await call(app, other.ben, "POST", `/api/rooms/${other.code}/ballot`, {
      ranking: [other.cal.playerId, other.ana.playerId],
    });
    await settle();
    expect(events.of("voting:changed")).toEqual([]);
  });

  test("fails for a room that isn't voting yet, or doesn't exist, or a bad payload", async () => {
    const { code, ana } = await lobby();
    const socket = await connect(url, ana.token);
    expect(await watch(socket, { code })).toEqual({ ok: false, code: "voting_not_open" });
    expect(await watch(socket, { code: "ZZZZZZ" })).toEqual({ ok: false, code: "room_not_found" });
    expect(await watch(socket, { code: 42 })).toEqual({ ok: false, code: "validation_failed" });
  });
});
