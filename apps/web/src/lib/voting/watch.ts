import type { RoomSocket } from "#lib/draft/live-draft-events.ts";

export interface VoteWatchHandlers {
  /** Someone voted or abstained, or the owner changed voting: read the vote again. */
  onChange: () => void;
  /** Whether changes are coming in. While they aren't, the page relies on polling. */
  onLive: (live: boolean) => void;
}

/**
 * Listens for changes to room `code`'s vote over `socket`, which isn't connected
 * yet. Returns a function that stops and disconnects.
 */
export function watchVotes(
  socket: RoomSocket,
  code: string,
  { onChange, onLive }: VoteWatchHandlers,
  renewToken: () => Promise<unknown> = async () => {},
): () => void {
  let watchedBefore = false;
  let renewed = false;

  // A reconnect is a new socket on the server, so the vote has to be watched again.
  const watch = async () => {
    let ack;
    try {
      ack = await socket.timeout(10_000).emitWithAck("voting:watch", { code });
    } catch {
      return onLive(false);
    }
    if (!ack.ok) {
      // The answer won't change by reconnecting: the page keeps polling instead.
      onLive(false);
      socket.disconnect();
      return;
    }
    onLive(true);
    renewed = false;
    // Whatever changed while the connection was down never arrives, so read it now.
    if (watchedBefore) onChange();
    watchedBefore = true;
  };
  const onDisconnect = () => onLive(false);
  // Socket.IO retries network failures by itself (`active` stays true). A refusal
  // from the server's auth check isn't retried: renew the token once and try again.
  const onConnectError = async (error: Error) => {
    if (socket.active) return;
    onLive(false);
    if (error.message === "unauthorized" && !renewed) {
      renewed = true;
      await renewToken();
      socket.connect();
    }
  };
  const onChanged = ({ code: changed }: { code: string }) => changed === code && onChange();

  socket.on("connect", watch);
  socket.on("disconnect", onDisconnect);
  socket.on("connect_error", onConnectError);
  socket.on("voting:changed", onChanged);
  socket.connect();
  return () => {
    socket.off("connect", watch);
    socket.off("disconnect", onDisconnect);
    socket.off("connect_error", onConnectError);
    socket.off("voting:changed", onChanged);
    socket.disconnect();
  };
}
