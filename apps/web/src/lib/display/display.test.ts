import { DEFAULT_ROOM_SETTINGS, type RoomView } from "@draft/api";
import { flushSync } from "svelte";
import { expect, test } from "vitest";
import { roomView } from "#lib/fixtures/api.ts";
import { ANA, ARTISTS, BEN, holding, opening, outbid, viewOf } from "#lib/fixtures/draft.ts";
import { FakeSocket } from "#lib/fixtures/fake-socket.ts";
import type { RoomSocket } from "#lib/live/live-draft-events.ts";
import { LiveRoom } from "#lib/live/live-room.svelte.ts";
import { SamplePlayer } from "#lib/samples/player.svelte.ts";
import { DisplayPage } from "./display.svelte.ts";

const drafting = (display = true): RoomView =>
  roomView({ status: "drafting", settings: { ...DEFAULT_ROOM_SETTINGS, display }, you: undefined });

/**
 * A display on room K7MPQ2, started, with the server's answer to `room:display`, and the room
 * as this browser's player sees it.
 */
function setup(ack: unknown, getRoom = () => Promise.resolve(roomView())) {
  const socket = new FakeSocket();
  socket.emitWithAck.mockResolvedValue(ack);
  const player = new SamplePlayer({
    load: () => Promise.reject(new Error("not in these tests")),
    createAudio: () => ({ pause: () => {} }) as unknown as HTMLAudioElement,
  });
  const page = new DisplayPage("K7MPQ2", {
    openDisplay: (code) =>
      new LiveRoom(socket as unknown as RoomSocket, code, "", undefined, "display"),
    getRoom: () => getRoom(),
    player,
  });
  const stop = page.start();
  return { socket, page, stop, player };
}

const snapshot = (build: typeof opening, version: number) => ({
  version,
  view: viewOf(build().state, ""),
  artists: ARTISTS,
  serverNow: build().now,
});

const update = (build: typeof opening, version: number) => ({
  version,
  view: viewOf(build().state, ""),
  events: [],
  serverNow: build().now,
});

test("connects as a display, and shows the lobby", async () => {
  const { socket, page, stop } = setup({
    ok: true,
    room: roomView({ you: undefined }),
    draft: null,
    connectedPlayerIds: [],
  });
  expect(page.stage).toBe("connecting");

  await socket.receive("connect");

  expect(socket.emitWithAck).toHaveBeenCalledWith("room:display", { code: "K7MPQ2" });
  expect(page.stage).toBe("lobby");
  stop();
  expect(socket.disconnect).toHaveBeenCalled();
});

test("follows the draft, keeping the lot's bids newest first", async () => {
  const { socket, page } = setup({
    ok: true,
    room: drafting(),
    draft: snapshot(opening, 2),
    connectedPlayerIds: [],
  });
  await socket.receive("connect");
  flushSync();
  expect(page.stage).toBe("draft");
  expect(page.bids).toEqual([]);

  await socket.receive("draft:update", update(holding, 3));
  await socket.receive("draft:update", update(outbid, 4));
  flushSync();
  expect(page.bids).toEqual([
    { playerId: BEN, amount: 6 },
    { playerId: ANA, amount: 3 },
  ]);
});

test("a new artist starts a new list of bids", async () => {
  const { socket, page } = setup({
    ok: true,
    room: drafting(),
    draft: snapshot(outbid, 4),
    connectedPlayerIds: [],
  });
  await socket.receive("connect");
  flushSync();
  expect(page.bids).toHaveLength(1);

  const next = update(opening, 5);
  next.view = { ...next.view, lot: { ...next.view.lot!, artistId: "someone-else" } };
  await socket.receive("draft:update", next);
  flushSync();
  expect(page.bids).toEqual([]);
});

test.each([
  { name: "drafting without a display", room: drafting(false), stage: "no_display" },
  { name: "voting", room: roomView({ status: "voting", you: undefined }), stage: "voting" },
])("a room that's $name shows that", async ({ room, stage }) => {
  const { socket, page } = setup({ ok: true, room, draft: null, connectedPlayerIds: [] });
  await socket.receive("connect");
  expect(page.stage).toBe(stage);
});

test("a refused join, and a deleted room, say so", async () => {
  const refused = setup({ ok: false, code: "display_off" });
  await refused.socket.receive("connect");
  expect(refused.page.stage).toBe("failed");
  expect(refused.page.live?.failure).toBe("display_off");

  const { socket, page } = setup({
    ok: true,
    room: roomView({ you: undefined }),
    draft: null,
    connectedPlayerIds: [],
  });
  await socket.receive("connect");
  await socket.receive("room:deleted", { code: "K7MPQ2" });
  expect(page.stage).toBe("deleted");
});

test.each([
  { name: "owns the room without a seat", you: { joined: false, isOwner: true }, hosting: true },
  { name: "owns the room and plays", you: { joined: true, isOwner: true }, hosting: false },
  { name: "doesn't own the room", you: { joined: false, isOwner: false }, hosting: false },
])("hosts from the display only when this browser $name", async ({ you, hosting }) => {
  const { page } = setup({ ok: false, code: "internal_error" }, async () =>
    roomView({ you: { playerId: "p9", ...you } }),
  );
  await Promise.resolve();
  expect(page.hosting).toBe(hosting);
});

test("the sound starts on, and turns off for someone to press when the browser refuses it", () => {
  const { page, player, stop } = setup({ ok: true, room: roomView(), draft: null });
  expect(page.sound).toBe(true);

  player.error = { artistId: "lucy", message: "The sample didn't play.", blocked: false };
  flushSync();
  expect(page.sound).toBe(true);

  player.error = { artistId: "lucy", message: "Press play to hear it.", blocked: true };
  flushSync();
  expect(page.sound).toBe(false);
  expect(player.error).toBeNull();

  page.toggleSound();
  expect(page.sound).toBe(true);
  stop();
});
