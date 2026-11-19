import type {
  ClientToServerEvents,
  DraftActionAck,
  DraftActionPayload,
  DraftPassPayload,
  ServerToClientEvents,
} from "@draft/api";
import type { Socket } from "socket.io-client";

/** The room server's socket. */
export type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

/** An action's result: the server's answer, or `no_response` when none came in time. */
export type DraftActionResult = DraftActionAck | { ok: false; code: "no_response" };

/** What a player can do in a draft. Each resolves with the server's answer. */
export interface DraftActions {
  setOffer(amount: number): Promise<DraftActionResult>;
  open(amount: number): Promise<DraftActionResult>;
  bid(amount: number): Promise<DraftActionResult>;
  /** Sit out the current high bid, until someone else bids. */
  pass(): Promise<DraftActionResult>;
  /** Sit out the rest of this lot. */
  fold(): Promise<DraftActionResult>;
  /** As the opener, let the next player open instead. */
  skip(): Promise<DraftActionResult>;
}

/** How long to wait for an acknowledgement before giving up on it. */
export const ACTION_TIMEOUT_MS = 10_000;

type ActionEvent = "draft:setOffer" | "draft:open" | "draft:bid";

/** The draft actions in room `code`, sent over `socket`. */
export function socketDraftActions(socket: RoomSocket, code: string): DraftActions {
  const answer = async (ack: Promise<DraftActionAck>): Promise<DraftActionResult> => {
    try {
      return await ack;
    } catch {
      return { ok: false, code: "no_response" };
    }
  };
  const send = (event: ActionEvent, amount: number) => {
    const payload: DraftActionPayload = { code, amount };
    return answer(socket.timeout(ACTION_TIMEOUT_MS).emitWithAck(event, payload));
  };
  const sit = (event: "draft:pass" | "draft:fold" | "draft:skip") => {
    const payload: DraftPassPayload = { code };
    return answer(socket.timeout(ACTION_TIMEOUT_MS).emitWithAck(event, payload));
  };
  return {
    setOffer: (amount) => send("draft:setOffer", amount),
    open: (amount) => send("draft:open", amount),
    bid: (amount) => send("draft:bid", amount),
    pass: () => sit("draft:pass"),
    fold: () => sit("draft:fold"),
    skip: () => sit("draft:skip"),
  };
}
