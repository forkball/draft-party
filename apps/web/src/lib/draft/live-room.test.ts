import type { DraftSnapshot, RoomJoinAck } from "@draft/api";
import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { roomView } from "#lib/components/fixtures.ts";
import { RoomSocketError } from "./errors.ts";
import { ANA, ARTISTS, BEN, holding, outbid, viewOf } from "./fixtures.ts";
import type { RoomSocket } from "./live-draft-events.ts";
import { LiveRoom } from "./live-room.svelte.ts";

type Handler = (...args: never[]) => unknown;

/** Just enough of a Socket.IO client socket, driven by the test. */
class FakeSocket {
  active = false;
  handlers = new Map<string, Set<Handler>>();
  emitWithAck = vi.fn<(event: string, payload: unknown) => Promise<unknown>>();
  connect = vi.fn(() => {
    this.active = true;
  });
  disconnect = vi.fn(() => {
    this.active = false;
  });
  on(event: string, handler: Handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
  }
  off(event: string, handler: Handler) {
    this.handlers.get(event)?.delete(handler);
  }
  timeout() {
    return this;
  }
  /** Delivers an event from the server. */
  async receive(event: string, ...args: unknown[]) {
    for (const handler of this.handlers.get(event) ?? [])
      await (handler as Handler)(...(args as never[]));
    flushSync();
  }
}

const NOW = Date.UTC(2026, 10, 18, 20, 0, 0);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

function snapshot(build: typeof holding, viewer: string, serverNow: number, version = 2) {
  return { version, view: viewOf(build().state, viewer), artists: ARTISTS, serverNow };
}

function setup(join: Partial<Extract<RoomJoinAck, { ok: true }>> = {}) {
  const socket = new FakeSocket();
  const room = roomView({ status: "drafting" });
  socket.emitWithAck.mockResolvedValue({
    ok: true,
    room,
    draft: null,
    connectedPlayerIds: [ANA],
    ...join,
  });
  const renew = vi.fn(async () => {});
  const live = new LiveRoom(socket as unknown as RoomSocket, "K7MPQ2", ANA, renew);
  const close = live.connect();
  return { socket, live, room, close, renew };
}

test("joins the room on connect, and keeps the snapshot and the clock offset", async () => {
  const draft: DraftSnapshot = snapshot(holding, ANA, NOW + 2000);
  const { socket, live } = setup({ draft, connectedPlayerIds: [ANA, BEN] });
  expect(live.status).toBe("connecting");

  await socket.receive("connect");

  expect(socket.emitWithAck).toHaveBeenCalledWith("room:join", { code: "K7MPQ2" });
  expect(live.status).toBe("live");
  expect(live.draft).toEqual({ version: 2, view: draft.view, artists: ARTISTS });
  expect(live.serverOffset).toBe(2000);
  expect([...live.online!]).toEqual([ANA, BEN]);
});

test("rejoins after a reconnect, and the new snapshot replaces the old", async () => {
  const { socket, live } = setup({ draft: snapshot(holding, ANA, NOW) });
  await socket.receive("connect");

  await socket.receive("disconnect");
  expect(live.status).toBe("reconnecting");

  socket.emitWithAck.mockResolvedValue({
    ok: true,
    room: roomView({ status: "drafting" }),
    draft: snapshot(outbid, ANA, NOW, 3),
    connectedPlayerIds: [ANA],
  });
  await socket.receive("connect");

  expect(socket.emitWithAck).toHaveBeenCalledTimes(2);
  expect(live.status).toBe("live");
  expect(live.draft?.version).toBe(3);
});

test("a refused join fails, with the reason", async () => {
  const socket = new FakeSocket();
  socket.emitWithAck.mockResolvedValue({ ok: false, code: "not_a_player" });
  const live = new LiveRoom(socket as unknown as RoomSocket, "K7MPQ2", ANA);
  live.connect();

  await socket.receive("connect");
  await socket.receive("disconnect");

  expect(live.status).toBe("failed");
  expect(live.failure).toBe("not_a_player");
});

test("renews a rejected token once, then gives up", async () => {
  const { socket, live, renew } = setup();
  socket.active = false;

  await socket.receive("connect_error", new Error("unauthorized"));
  expect(renew).toHaveBeenCalledOnce();
  expect(socket.connect).toHaveBeenCalledTimes(2);

  socket.active = false;
  await socket.receive("connect_error", new Error("unauthorized"));
  expect(renew).toHaveBeenCalledOnce();
  expect(live.status).toBe("failed");
  expect(live.failure).toBe("unauthorized");
});

test("presence, room updates and the draft start", async () => {
  const { socket, live, room } = setup({ room: roomView({ status: "lobby" }) });
  await socket.receive("connect");

  await socket.receive("presence", { code: "K7MPQ2", connectedPlayerIds: [ANA, BEN] });
  expect([...live.online!]).toEqual([ANA, BEN]);

  const { you: _you, ...broadcast } = room;
  await socket.receive("room:updated", { room: { ...broadcast, status: "lobby" } });
  // Broadcasts leave out `you`, so the one from joining is kept.
  expect(live.room?.you).toEqual(room.you);

  const draft = snapshot(holding, ANA, NOW, 1);
  await socket.receive("draft:started", { room: { ...broadcast, status: "drafting" }, draft });
  expect(live.room?.status).toBe("drafting");
  expect(live.draft?.view).toEqual(draft.view);
});

test("knows when the owner deletes the room", async () => {
  const { socket, live } = setup({ room: roomView({ status: "lobby" }) });
  await socket.receive("connect");
  expect(live.deleted).toBe(false);

  await socket.receive("room:deleted", { code: "K7MPQ2" });
  expect(live.deleted).toBe(true);
});

test("draft updates replace the view, skip stale versions and describe what happened", async () => {
  const { socket, live } = setup({ draft: snapshot(holding, ANA, NOW, 2) });
  await socket.receive("connect");
  const next = outbid();

  await socket.receive("draft:update", {
    version: 3,
    view: viewOf(next.state, ANA),
    events: next.events,
    serverNow: NOW + 500,
  });
  expect(live.draft?.version).toBe(3);
  expect(live.draft?.artists).toBe(ARTISTS);
  expect(live.serverOffset).toBe(500);
  expect(live.feedback).toEqual({ id: 3, announcements: ["Ben bid $6."], outbid: true });

  await socket.receive("draft:update", {
    version: 3,
    view: viewOf(holding().state, ANA),
    events: [],
    serverNow: NOW,
  });
  expect(live.draft?.view).toEqual(viewOf(next.state, ANA));
});

test("start sends room:start, and a refusal throws its code", async () => {
  const { socket, live } = setup();
  socket.emitWithAck.mockResolvedValueOnce({ ok: true });
  await live.start();
  expect(socket.emitWithAck).toHaveBeenLastCalledWith("room:start", { code: "K7MPQ2" });

  socket.emitWithAck.mockResolvedValueOnce({ ok: false, code: "not_enough_players" });
  await expect(live.start()).rejects.toEqual(new RoomSocketError("not_enough_players"));
});

test("closing stops listening and disconnects", async () => {
  const { socket, close } = setup();
  close();
  expect(socket.disconnect).toHaveBeenCalled();
  expect([...socket.handlers.values()].every((set) => set.size === 0)).toBe(true);
});

test("draft actions name the room, and resolve with the server's answer", async () => {
  const { socket, live } = setup();
  socket.emitWithAck.mockResolvedValueOnce({ ok: true });
  expect(await live.actions.bid(5)).toEqual({ ok: true });
  expect(socket.emitWithAck).toHaveBeenLastCalledWith("draft:bid", { code: "K7MPQ2", amount: 5 });

  socket.emitWithAck.mockResolvedValueOnce({ ok: false, code: "too_low" });
  expect(await live.actions.open(2)).toEqual({ ok: false, code: "too_low" });
  expect(socket.emitWithAck).toHaveBeenLastCalledWith("draft:open", { code: "K7MPQ2", amount: 2 });

  socket.emitWithAck.mockResolvedValueOnce({ ok: true });
  await live.actions.setOffer(3);
  expect(socket.emitWithAck).toHaveBeenLastCalledWith("draft:setOffer", {
    code: "K7MPQ2",
    amount: 3,
  });
});

test("a draft action with no acknowledgement in time resolves with no_response", async () => {
  const { socket, live } = setup();
  // What Socket.IO does when `timeout()` runs out.
  socket.emitWithAck.mockRejectedValueOnce(new Error("operation has timed out"));
  expect(await live.actions.bid(5)).toEqual({ ok: false, code: "no_response" });
});
