import { REJECTION_REASONS, type GameEvent, type RejectionReason } from "@draft/game";
import { z } from "zod";
import type { DraftSnapshot, DraftView } from "./draft.ts";
import type { ErrorCode } from "./errors.ts";
import { RoomCodeSchema, type RoomView } from "./rooms.ts";

// The Socket.IO contract between the room server and the web app. Clients connect
// with `auth: { token }` (their guest token). A missing or bad token fails the
// connection with `connect_error` and the message `unauthorized`.
//
// Every client → server event takes one payload and an acknowledgement callback.
// The server validates the payload with the matching schema below and always
// answers through the acknowledgement: `{ ok: true, … }` or `{ ok: false, code }`.

/** The codes from `ERROR_STATUS` that a socket acknowledgement can fail with. */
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
  // `room:start`: a player other than the owner hasn't said they're ready.
  "players_not_ready",
  // `room:start`: a tier of the catalog has too few artists for this many players.
  "pool_too_small",
  // A draft action for a room with no draft running: still in the lobby, or already voting.
  "draft_not_running",
  // `room:display`: the room is drafting without a shared display.
  "display_off",
  // `voting:watch`: the room is still in the lobby or drafting.
  "voting_not_open",
  // Something unexpected failed on the server, like the database.
  "internal_error",
] as const satisfies readonly ErrorCode[];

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
   * the draft. Also `null` for a draft whose saved state the server couldn't
   * pick back up after a restart.
   */
  draft: DraftSnapshot | null;
  /** The room's players with at least one connected socket, this one included. */
  connectedPlayerIds: string[];
}>;

/**
 * `room:display`: subscribe a shared screen to a room's updates, without taking a seat. Anyone
 * with the code can, in the lobby, and while the room drafts with `settings.display` on. The
 * acknowledgement is `room:join`'s, with the draft as nobody in particular sees it. Call it
 * again after reconnecting.
 */
export const RoomDisplayPayloadSchema = z.strictObject({ code: RoomCodeSchema });
export type RoomDisplayPayload = z.input<typeof RoomDisplayPayloadSchema>;

/**
 * `voting:watch`: get `voting:changed` for a room's vote, from the end of the
 * draft on. Anyone can watch, as anyone can read the ballot counts over HTTP. Call
 * it again after reconnecting.
 */
export const VotingWatchPayloadSchema = z.strictObject({ code: RoomCodeSchema });
export type VotingWatchPayload = z.input<typeof VotingWatchPayloadSchema>;

export type VotingWatchAck = Ack;

/** `room:start`: start the draft. Owner only. Everyone in the room then gets `draft:started`. */
export const RoomStartPayloadSchema = z.strictObject({ code: RoomCodeSchema });
export type RoomStartPayload = z.input<typeof RoomStartPayloadSchema>;

export type RoomStartAck = Ack;

/**
 * `draft:setOffer`, `draft:open` and `draft:bid`: the three things a player does
 * in a draft. The player is whoever the socket's guest token says, never a field.
 * `setOffer` is the opener's offer field, sent as they type.
 */
export const DraftActionPayloadSchema = z.strictObject({
  code: RoomCodeSchema,
  /** Whole dollars. The rules check it against the lot and the player's budget. */
  amount: z.int().min(0),
});
export type DraftActionPayload = z.input<typeof DraftActionPayloadSchema>;

/**
 * `draft:pass`: sit out the rest of the lot. When nobody else could still
 * outbid the high bidder, they win the lot at once.
 *
 * `draft:skip`: the opener passes on opening, and the next player opens instead.
 * When everyone has skipped, the artist is dropped.
 */
export const DraftPassPayloadSchema = z.strictObject({ code: RoomCodeSchema });
export type DraftPassPayload = z.input<typeof DraftPassPayloadSchema>;

/**
 * Every code a draft action can fail with: the rules' reasons (`@draft/game`'s
 * `RejectionReason`), the socket's own codes, and `server_error` when saving the
 * action failed, so nothing changed and nobody was told it happened.
 */
export const DRAFT_ACTION_ERROR_CODES = [
  ...REJECTION_REASONS,
  ...SOCKET_ERROR_CODES,
  "server_error",
] as const satisfies readonly (RejectionReason | ErrorCode)[];

export type DraftActionErrorCode = (typeof DRAFT_ACTION_ERROR_CODES)[number];

export type DraftActionAck = { ok: true } | { ok: false; code: DraftActionErrorCode };

type DraftActionEvent = (
  payload: DraftActionPayload,
  ack: (response: DraftActionAck) => void,
) => void;

type DraftPassEvent = (payload: DraftPassPayload, ack: (response: DraftActionAck) => void) => void;

export interface ClientToServerEvents {
  "room:join": (payload: RoomJoinPayload, ack: (response: RoomJoinAck) => void) => void;
  "room:display": (payload: RoomDisplayPayload, ack: (response: RoomJoinAck) => void) => void;
  "room:start": (payload: RoomStartPayload, ack: (response: RoomStartAck) => void) => void;
  "voting:watch": (payload: VotingWatchPayload, ack: (response: VotingWatchAck) => void) => void;
  "draft:setOffer": DraftActionEvent;
  "draft:open": DraftActionEvent;
  "draft:bid": DraftActionEvent;
  "draft:pass": DraftPassEvent;
  "draft:skip": DraftPassEvent;
}

// --- Server → client ---
// Each goes to every socket that joined the room, with `room:join`, except
// `voting:changed`, which goes to the sockets watching its vote. A shared display
// (`room:display`) gets them too, except `presence`.

/** A player joined or left the lobby, or the owner changed a setting. */
export interface RoomUpdatedPayload {
  /** Without `you`: it's the same for everyone. */
  room: RoomView;
}

/** The owner deleted the room. Nothing more comes for it. */
export interface RoomDeletedPayload {
  code: string;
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

/**
 * Sent after every saved change to a draft: an action, or a countdown running out.
 * Each player gets their own view, because only the opener's has the offer field.
 */
export interface DraftUpdatePayload {
  /** One more than the last update's. A client skips any update older than what it shows. */
  version: number;
  view: DraftView;
  /** What happened, to drive feedback like "Ben outbid you". */
  events: GameEvent[];
  /** The server's clock when this was sent, in epoch ms. */
  serverNow: number;
}

/**
 * A ballot, an abstention, or the owner's change to voting was saved. It says
 * only that something changed: each client reads what it may see over HTTP.
 */
export interface VotingChangedPayload {
  code: string;
}

export interface ServerToClientEvents {
  "room:updated": (payload: RoomUpdatedPayload) => void;
  "room:deleted": (payload: RoomDeletedPayload) => void;
  presence: (payload: PresencePayload) => void;
  "draft:started": (payload: DraftStartedPayload) => void;
  /** The draft changed. The last one has `view.phase` `complete`, and the room then moves to voting. */
  "draft:update": (payload: DraftUpdatePayload) => void;
  "voting:changed": (payload: VotingChangedPayload) => void;
}
