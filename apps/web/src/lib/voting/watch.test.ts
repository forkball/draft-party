import { expect, test, vi } from "vitest";
import { FakeSocket } from "#lib/fixtures/fake-socket.ts";
import type { RoomSocket } from "#lib/live/live-draft-events.ts";
import { watchVotes } from "./watch.ts";

function setup(ack: unknown = { ok: true }) {
  const socket = new FakeSocket();
  socket.emitWithAck.mockResolvedValue(ack);
  const onChange = vi.fn();
  const onLive = vi.fn();
  const renewToken = vi.fn(async () => {});
  const stop = watchVotes(
    socket as unknown as RoomSocket,
    "K7MPQ2",
    { onChange, onLive },
    renewToken,
  );
  return { socket, onChange, onLive, renewToken, stop };
}

test("watches the vote once connected, and passes on its changes", async () => {
  const { socket, onChange, onLive } = setup();
  expect(socket.connect).toHaveBeenCalled();
  await socket.receive("connect");
  expect(socket.emitWithAck).toHaveBeenCalledWith("voting:watch", { code: "K7MPQ2" });
  expect(onLive).toHaveBeenLastCalledWith(true);
  // The page has only just read the vote.
  expect(onChange).not.toHaveBeenCalled();

  await socket.receive("voting:changed", { code: "K7MPQ2" });
  await socket.receive("voting:changed", { code: "OTHER1" });
  expect(onChange).toHaveBeenCalledTimes(1);
});

test("after a reconnect, watches again and reads what it missed", async () => {
  const { socket, onChange, onLive } = setup();
  await socket.receive("connect");
  await socket.receive("disconnect");
  expect(onLive).toHaveBeenLastCalledWith(false);

  await socket.receive("connect");
  expect(socket.emitWithAck).toHaveBeenCalledTimes(2);
  expect(onLive).toHaveBeenLastCalledWith(true);
  expect(onChange).toHaveBeenCalledTimes(1);
});

test("a refused watch stops the connection, and leaves the page polling", async () => {
  const { socket, onLive } = setup({ ok: false, code: "voting_not_open" });
  await socket.receive("connect");
  expect(onLive).toHaveBeenLastCalledWith(false);
  expect(socket.disconnect).toHaveBeenCalled();
});

test("a rejected token is renewed once before giving up", async () => {
  const { socket, onLive, renewToken } = setup();
  socket.active = false;
  await socket.receive("connect_error", new Error("unauthorized"));
  expect(renewToken).toHaveBeenCalledTimes(1);
  expect(socket.connect).toHaveBeenCalledTimes(2);

  socket.active = false;
  await socket.receive("connect_error", new Error("unauthorized"));
  expect(renewToken).toHaveBeenCalledTimes(1);
  expect(socket.connect).toHaveBeenCalledTimes(2);
  expect(onLive).toHaveBeenLastCalledWith(false);
});

test("stopping disconnects and stops listening", async () => {
  const { socket, onChange, stop } = setup();
  await socket.receive("connect");
  stop();
  expect(socket.disconnect).toHaveBeenCalled();
  await socket.receive("voting:changed", { code: "K7MPQ2" });
  expect(onChange).not.toHaveBeenCalled();
});
