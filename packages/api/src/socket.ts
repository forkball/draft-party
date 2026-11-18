import { z } from "zod";
import type { DraftSnapshot } from "./draft.ts";
import { RoomCodeSchema, type RoomView } from "./rooms.ts";

// The Socket.IO contract between the room server and the web app. Clients connect
// with `auth: { token }` (their guest token). A missing or bad token fails the
// connection with `connect_error` and the message `unauthorized`.
//
// Every client → server event takes one payload and an acknowledgement callback.
// The server validates the payload with the matching schema below and always
// answers through the acknowledgement: `{ ok: true, … }` or `{ ok: false, code }`.

/** Every code a socket acknowledgement can fail with. */
export const SOCKET_ERROR_CODES = [
  // The payload didn't match its schema.
  "validation_failed",
  "room_not_found",
  // `room:join`: only the room's players can join its channel.
  "not_a_player",
  // `room:start`: only the room owner can start the draft.
  "not_owner",
  // `room:start`: the draft has already started.
  "room_locked",
  // `room:start`: fewer than MIN_PLAYERS players.
  "not_enough_players",
  // `room:start`: a tier of the catalog has too few artists for this many players.
  "pool_too_small",
  // Something unexpected failed on the server, like the database.
  "internal_error",
] as const;

export type SocketErrorCode = (typeof SOCKET_ERROR_CODES)[number];

/** An acknowledgement: success with `T`'s fields, or failure with a code. */
export type Ack<T extends object = object> =
  ({ ok: true } & T) | { ok: false; code: SocketErrorCode };

// --- Client → server ---

/** `room:join`: subscribe to a room's updates. Call it again after reconnecting. */
export const RoomJoinPayloadSchema = z.strictObject({ code: RoomCodeSchema });
export type RoomJoinPayload = z.input<typeof RoomJoinPayloadSchema>;

export type RoomJoinAck = Ack<{
  room: RoomView;
  /**
   * The live draft, while the room is drafting. `null` in the lobby, and after
   * the draft. Until restart recovery exists, also `null` for a draft that was
   * running when the server restarted.
   */
  draft: DraftSnapshot | null;
  /** The room's players with at least one connected socket, this one included. */
  connectedPlayerIds: string[];
}>;

/** `room:start`: start the draft. Owner only. Everyone in the room then gets `draft:started`. */
export const RoomStartPayloadSchema = z.strictObject({ code: RoomCodeSchema });
export type RoomStartPayload = z.input<typeof RoomStartPayloadSchema>;

export type RoomStartAck = Ack;

export interface ClientToServerEvents {
  "room:join": (payload: RoomJoinPayload, ack: (response: RoomJoinAck) => void) => void;
  "room:start": (payload: RoomStartPayload, ack: (response: RoomStartAck) => void) => void;
}

// --- Server → client ---
// Each goes to every socket that joined the room, with `room:join`.

/** A player joined or left the lobby, or the owner changed a setting. */
export interface RoomUpdatedPayload {
  /** Without `you`: it's the same for everyone. */
  room: RoomView;
}

/** Sent when a player's first socket joins a room, or their last one leaves it. */
export interface PresencePayload {
  code: string;
  connectedPlayerIds: string[];
}

/** The owner started the draft. `room.status` is now `drafting`. */
export interface DraftStartedPayload {
  room: RoomView;
  draft: DraftSnapshot;
}

export interface ServerToClientEvents {
  "room:updated": (payload: RoomUpdatedPayload) => void;
  presence: (payload: PresencePayload) => void;
  "draft:started": (payload: DraftStartedPayload) => void;
}
