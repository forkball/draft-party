import type { RoomJoinAck } from "@draft/api";
import { beforeAll, expect, test } from "vitest";
import type { Services } from "../services.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { call, createRoom, join, newGuest, ready } from "../test/http.ts";
import { useRoomServer, type TestRoomServer } from "../test/room-server.ts";
import { connect, next, record, settle, type ClientSocket } from "../test/socket.ts";

const ACK_TIMEOUT_MS = 2_000;

function send(
  socket: ClientSocket,
  event: "room:join" | "room:display" | "room:start",
  code: string,
) {
  return socket.timeout(ACK_TIMEOUT_MS).emitWithAck(event, { code });
}

/** Opens a room on a shared display, failing the test if the server refuses. */
async function show(socket: ClientSocket, code: string) {
  const ack = await send(socket, "room:display", code);
  if (!ack.ok) throw new Error(`room:display ${code}: ${ack.code}`);
  return ack as Extract<RoomJoinAck, { ok: true }>;
}

describeWithDatabase("shared display", () => {
  const server = useRoomServer(useTestDatabase());
  let app: TestRoomServer["app"];
  let services: Services;
  let url: string;
  beforeAll(() => ({ app, services, url } = server));

  /** Ana's room, with Ben ready and both connected as players, and a stranger's display on it. */
  async function room({ display = true } = {}) {
    const ana = await newGuest(app);
    const ben = await newGuest(app);
    const { code } = await createRoom(app, ana, { displayName: "Ana", settings: { display } });
    await join(app, ben, code, "Ben");
    await ready(app, ben, code);
    const anaSocket = await connect(url, ana.token);
    const benSocket = await connect(url, ben.token);
    for (const socket of [anaSocket, benSocket]) await send(socket, "room:join", code);
    const screen = await connect(url, (await newGuest(app)).token);
    return { ana, ben, code, anaSocket, benSocket, screen };
  }

  test("anyone with the code can show the lobby, without taking a seat or showing as online", async () => {
    const { ana, ben, code, anaSocket, screen } = await room();
    const presence = record(anaSocket);

    const ack = await show(screen, code);
    expect(ack.room.players.map((p) => p.displayName)).toEqual(["Ana", "Ben"]);
    expect(ack.room).not.toHaveProperty("you.joined", true);
    expect(ack.draft).toBeNull();
    expect(new Set(ack.connectedPlayerIds)).toEqual(new Set([ana.playerId, ben.playerId]));

    await settle();
    expect(presence.of("presence")).toEqual([]);
  });

  test("lobby changes reach the display", async () => {
    const { code, screen } = await room();
    await show(screen, code);
    const updated = next(screen, "room:updated");
    await join(app, await newGuest(app), code, "Cal");
    expect((await updated).room.players.map((p) => p.displayName)).toEqual(["Ana", "Ben", "Cal"]);
  });

  test("the draft reaches the display as nobody's: never the opener's offer field", async () => {
    const { code, anaSocket, screen } = await room();
    await show(screen, code);

    const started = next(screen, "draft:started");
    expect(await send(anaSocket, "room:start", code)).toEqual({ ok: true });
    const { draft } = await started;
    expect(draft.view.lot?.artistId).toBeDefined();
    expect(draft.view.lot).not.toHaveProperty("offerField");

    const live = services.liveRooms.get(code)!;
    const opener = live.state.lot!.openerId;
    const events = record(screen);
    const opened = next(screen, "draft:update");
    await live.act({ type: "setOffer", playerId: opener, amount: 4 });
    await live.act({ type: "open", playerId: opener, amount: 5 });
    await opened;
    await settle();
    const updates = events.of("draft:update");
    expect(updates.map((u) => u.events.map((e) => e.type))).not.toContainEqual(["offerChanged"]);
    expect(updates.at(-1)!.view.lot?.highBid).toEqual({ playerId: opener, amount: 5 });
    for (const update of updates) expect(update.view.lot).not.toHaveProperty("offerField");

    // A display that opens mid-draft gets the snapshot.
    const late = await connect(url, (await newGuest(app)).token);
    expect((await show(late, code)).draft?.version).toBe(live.version);
  });

  test("a room drafting without a display tells its displays so, then sends them nothing", async () => {
    const { code, anaSocket, screen } = await room({ display: false });
    await show(screen, code);
    const events = record(screen);

    const updated = next(screen, "room:updated");
    await send(anaSocket, "room:start", code);
    expect((await updated).room.status).toBe("drafting");
    const live = services.liveRooms.get(code)!;
    await live.act({ type: "open", playerId: live.state.lot!.openerId, amount: 1 });
    await settle();
    expect(events.received.map((r) => r.event)).toEqual(["room:updated"]);

    expect(await send(screen, "room:display", code)).toEqual({ ok: false, code: "display_off" });
  });

  test("a host without a seat starts the draft from the display, and every player gets it", async () => {
    const host = await newGuest(app);
    const [ana, ben] = [await newGuest(app), await newGuest(app)];
    const { code } = await createRoom(app, host, {});
    for (const [guest, name] of [
      [ana, "Ana"],
      [ben, "Ben"],
    ] as const) {
      await join(app, guest, code, name);
      await ready(app, guest, code);
    }
    const anaSocket = await connect(url, ana.token);
    await send(anaSocket, "room:join", code);
    const screen = await connect(url, host.token);
    expect((await show(screen, code)).room.players.map((p) => p.displayName)).toEqual([
      "Ana",
      "Ben",
    ]);

    const toPlayer = next(anaSocket, "draft:started");
    const toScreen = next(screen, "draft:started");
    expect(await send(screen, "room:start", code)).toEqual({ ok: true });
    expect((await toPlayer).draft.view.order).toHaveLength(2);
    expect((await toScreen).draft.view.lot).not.toHaveProperty("offerField");
  });

  test("deleting the room tells the display", async () => {
    const { ana, code, screen } = await room();
    await show(screen, code);
    const deleted = next(screen, "room:deleted");
    await call(app, ana, "DELETE", `/api/rooms/${code}`);
    expect(await deleted).toEqual({ code });
  });

  test("an unknown code is room_not_found", async () => {
    const { screen } = await room();
    expect(await send(screen, "room:display", "ZZZZZZ")).toEqual({
      ok: false,
      code: "room_not_found",
    });
  });
});
