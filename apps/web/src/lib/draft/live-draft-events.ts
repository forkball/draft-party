// TODO(#13): the live draft loop adds these events to `@draft/api`'s socket
// contract. Until it lands, they're typed here from issue #13's spec, and
// nothing else in the app names them. When it does, import the types from
// `@draft/api` instead, and this is the only file to change.
import type {
  ClientToServerEvents,
  DraftView,
  ServerToClientEvents,
  SocketErrorCode,
} from "@draft/api";
import type { GameEvent, RejectionReason } from "@draft/game";
import type { Socket } from "socket.io-client";

/**
 * Why the server refused a draft action: the game's reason, a socket error, or
 * `server_error` when saving it failed.
 */
export type DraftActionCode = RejectionReason | SocketErrorCode | "server_error";

export type DraftActionAck = { ok: true } | { ok: false; code: DraftActionCode };

/** `draft:update`: sent to the whole room after every saved change. */
export interface DraftUpdatePayload {
  version: number;
  view: DraftView;
  /** What happened, to drive feedback like "Ben outbid you". */
  events: GameEvent[];
  serverNow: number;
}

type ActionEvent = (payload: { amount: number }, ack: (response: DraftActionAck) => void) => void;

interface DraftClientEvents {
  /** The opener's offer field, sent as they type. */
  "draft:setOffer": ActionEvent;
  "draft:open": ActionEvent;
  "draft:bid": ActionEvent;
}

interface DraftServerEvents {
  "draft:update": (payload: DraftUpdatePayload) => void;
}

/** The room server's socket, with the live draft's events. */
export type RoomSocket = Socket<
  ServerToClientEvents & DraftServerEvents,
  ClientToServerEvents & DraftClientEvents
>;

/** An action's result: the server's answer, or `no_response` when none came in time. */
export type DraftActionResult = DraftActionAck | { ok: false; code: "no_response" };

/** The three things a player can do in a draft. Each resolves with the server's answer. */
export interface DraftActions {
  setOffer(amount: number): Promise<DraftActionResult>;
  open(amount: number): Promise<DraftActionResult>;
  bid(amount: number): Promise<DraftActionResult>;
}

/** How long to wait for an acknowledgement before giving up on it. */
export const ACTION_TIMEOUT_MS = 10_000;

export function socketDraftActions(socket: RoomSocket): DraftActions {
  const send = async (
    event: keyof DraftClientEvents,
    amount: number,
  ): Promise<DraftActionResult> => {
    try {
      return await socket.timeout(ACTION_TIMEOUT_MS).emitWithAck(event, { amount });
    } catch {
      return { ok: false, code: "no_response" };
    }
  };
  return {
    setOffer: (amount) => send("draft:setOffer", amount),
    open: (amount) => send("draft:open", amount),
    bid: (amount) => send("draft:bid", amount),
  };
}
