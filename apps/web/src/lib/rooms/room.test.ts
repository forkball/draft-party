import type { RoomView } from "@draft/api";
import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { apiError, roomView } from "#lib/components/fixtures.ts";
import { FakeSocket } from "#lib/draft/fake-socket.ts";
import { ANA, ARTISTS, complete, holding, viewOf } from "#lib/draft/fixtures.ts";
import type { RoomSocket } from "#lib/draft/live-draft-events.ts";
import { LiveRoom } from "#lib/draft/live-room.svelte.ts";
import { REFRESH_MS, RoomPage, TO_VOTING_DELAY_MS } from "./room.svelte.ts";

const CODE = "K7MPQ2";
const outsider = roomView({ you: { playerId: ANA, joined: false, isOwner: false } });
const player = roomView({ you: { playerId: ANA, joined: true, isOwner: true } });
const { you: _, ...broadcast } = player;

let stop: (() => void) | undefined;
let hidden = false;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  hidden = false;
  vi.spyOn(document, "hidden", "get").mockImplementation(() => hidden);
});
afterEach(() => {
  stop?.();
  stop = undefined;
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Lets pending promises resolve, then runs the effects they set off. */
async function settle() {
  await vi.advanceTimersByTimeAsync(0);
  flushSync();
}

function setup(first: RoomView | Error = player) {
  const socket = new FakeSocket();
  socket.emitWithAck.mockResolvedValue({
    ok: true,
    room: broadcast,
    draft: null,
    connectedPlayerIds: [ANA],
  });
  const live = new LiveRoom(socket as unknown as RoomSocket, CODE, ANA);
  const getRoom = vi.fn<(code: string) => Promise<RoomView>>();
  if (first instanceof Error) getRoom.mockRejectedValue(first);
  else getRoom.mockResolvedValue(first);
  const openLive = vi.fn(async () => live);
  const toVoting = vi.fn();
  const room = new RoomPage(CODE, { getRoom, openLive, toVoting });
  stop = room.start();
  return { room, socket, live, getRoom, openLive, toVoting };
}

test("loads the room, and stays off the live connection until you've joined", async () => {
  const { room, getRoom, openLive } = setup(outsider);
  await settle();

  expect(getRoom).toHaveBeenCalledWith(CODE);
  expect(room.room).toEqual(outsider);
  expect(room.joined).toBe(false);
  expect(room.isOwner).toBe(false);
  expect(openLive).not.toHaveBeenCalled();
});

test("polls until the live connection is up, and not while the tab is hidden", async () => {
  const { getRoom, socket } = setup(outsider);
  await settle();
  expect(getRoom).toHaveBeenCalledTimes(1);

  await vi.advanceTimersByTimeAsync(REFRESH_MS);
  expect(getRoom).toHaveBeenCalledTimes(2);

  hidden = true;
  await vi.advanceTimersByTimeAsync(REFRESH_MS);
  expect(getRoom).toHaveBeenCalledTimes(2);

  // Coming back into view asks at once.
  hidden = false;
  document.dispatchEvent(new Event("visibilitychange"));
  await settle();
  expect(getRoom).toHaveBeenCalledTimes(3);

  getRoom.mockResolvedValue(player);
  await vi.advanceTimersByTimeAsync(REFRESH_MS);
  await settle();
  await socket.receive("connect");
  const calls = getRoom.mock.calls.length;
  await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
  expect(getRoom).toHaveBeenCalledTimes(calls);
});

test("joining opens the live connection, whose room wins but keeps `you` from HTTP", async () => {
  const { room, socket, openLive } = setup(outsider);
  await settle();

  room.received(player);
  await settle();
  expect(openLive).toHaveBeenCalledWith(CODE);
  expect(socket.connect).toHaveBeenCalled();

  await socket.receive("connect");
  expect(room.live?.status).toBe("live");
  expect(room.room).toEqual({ ...broadcast, you: player.you });
  expect(room.joined).toBe(true);
  expect(room.isOwner).toBe(true);

  await socket.receive("room:updated", { room: { ...broadcast, maxPlayers: 6 } });
  expect(room.room).toEqual({ ...broadcast, maxPlayers: 6, you: player.you });
});

test("a failed first load is an error, but a blip keeps the last room", async () => {
  const { room, getRoom } = setup(apiError(500, "internal_error"));
  await settle();
  expect(room.error).toBeDefined();
  expect(room.room).toBeUndefined();

  getRoom.mockResolvedValue(outsider);
  await vi.advanceTimersByTimeAsync(REFRESH_MS);
  expect(room.error).toBeUndefined();
  expect(room.room).toEqual(outsider);

  getRoom.mockRejectedValue(apiError(500, "internal_error"));
  await vi.advanceTimersByTimeAsync(REFRESH_MS);
  expect(room.error).toBeUndefined();
  expect(room.room).toEqual(outsider);
});

test("a room that's gone is an error even after it loaded", async () => {
  const { room, getRoom } = setup(outsider);
  await settle();

  getRoom.mockRejectedValue(apiError(404, "room_not_found"));
  await vi.advanceTimersByTimeAsync(REFRESH_MS);
  expect(room.error).toBeDefined();
});

test("moves on to voting a beat after the draft completes", async () => {
  const { room, socket, toVoting } = setup();
  await settle();
  await socket.receive("connect");

  const started = { version: 1, view: viewOf(holding().state, ANA), artists: ARTISTS };
  await socket.receive("draft:started", {
    room: { ...broadcast, status: "drafting" },
    draft: { ...started, serverNow: Date.now() },
  });
  expect(room.draft?.view.phase).not.toBe("complete");
  expect(room.finished).toBe(false);

  await socket.receive("draft:update", {
    version: 2,
    view: viewOf(complete().state, ANA),
    events: [],
    serverNow: Date.now(),
  });
  expect(room.finished).toBe(true);

  await vi.advanceTimersByTimeAsync(TO_VOTING_DELAY_MS - 1);
  expect(toVoting).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(toVoting).toHaveBeenCalledOnce();
});

test("stopping closes the connection and stops polling", async () => {
  const { room, socket, getRoom } = setup();
  await settle();
  await socket.receive("connect");

  stop!();
  stop = undefined;
  expect(socket.disconnect).toHaveBeenCalled();
  expect(room.live).toBeUndefined();

  const calls = getRoom.mock.calls.length;
  await vi.advanceTimersByTimeAsync(REFRESH_MS * 3);
  expect(getRoom).toHaveBeenCalledTimes(calls);
});
