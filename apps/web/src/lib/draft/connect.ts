import { PUBLIC_API_URL } from "$app/env/public";
import { io } from "socket.io-client";
import { account, guestToken, renewGuestToken } from "#lib/api/endpoints.ts";
import type { RoomSocket } from "./live-draft-events.ts";
import { LiveRoom } from "./live-room.svelte.ts";

/**
 * Opens a room's live connection to the room server, as this browser's player.
 * Call `connect()` on the result, and the function it returns to close it.
 */
export async function openLiveRoom(code: string): Promise<LiveRoom> {
  // Asking who we are also makes sure the stored token is still accepted.
  const { playerId } = await account().me();
  const socket: RoomSocket = io(PUBLIC_API_URL, {
    autoConnect: false,
    // A function, so every reconnect sends the current token.
    auth: (send) => void guestToken().then((token) => send({ token })),
  });
  return new LiveRoom(socket, code, playerId, renewGuestToken);
}
