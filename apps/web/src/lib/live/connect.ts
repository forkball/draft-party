import { PUBLIC_API_URL } from "$app/env/public";
import { io } from "socket.io-client";
import { account, guestToken, renewGuestToken } from "#lib/api/endpoints.ts";
import type { RoomSocket } from "./live-draft-events.ts";
import { LiveRoom } from "./live-room.svelte.ts";
import { watchVotes, type VoteWatchHandlers } from "#lib/voting/watch.ts";

/**
 * Opens a room's live connection to the room server, as this browser's player.
 * Call `connect()` on the result, and the function it returns to close it.
 */
export async function openLiveRoom(code: string): Promise<LiveRoom> {
  // Asking who we are also makes sure the stored token is still accepted.
  const { playerId } = await account().me();
  return new LiveRoom(roomServerSocket(), code, playerId, renewGuestToken);
}

/**
 * Opens a room on a shared display: the room and its draft as anyone with the code sees
 * them, without taking a seat. Call `connect()` on the result, as with `openLiveRoom`.
 */
export function openDisplayRoom(code: string): LiveRoom {
  return new LiveRoom(roomServerSocket(), code, "", renewGuestToken, "display");
}

/** A socket to the room server, as this browser's player. Not connected yet. */
function roomServerSocket(): RoomSocket {
  return io(PUBLIC_API_URL, {
    autoConnect: false,
    // A function, so every reconnect sends the current token.
    auth: (send) => void guestToken().then((token) => send({ token })),
  });
}

/** Watches room `code`'s vote on the room server. Returns a function that stops. */
export function openVoteWatch(code: string, handlers: VoteWatchHandlers): () => void {
  return watchVotes(roomServerSocket(), code, handlers, renewGuestToken);
}
