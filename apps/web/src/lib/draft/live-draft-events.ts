import type {
  ClientToServerEvents,
  DraftActionAck,
  DraftActionPayload,
  ServerToClientEvents,
} from "@draft/api";
import type { Socket } from "socket.io-client";

/** The room server's socket. */
export type RoomSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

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

type ActionEvent = "draft:setOffer" | "draft:open" | "draft:bid";

/** The draft actions in room `code`, sent over `socket`. */
export function socketDraftActions(socket: RoomSocket, code: string): DraftActions {
  const send = async (event: ActionEvent, amount: number): Promise<DraftActionResult> => {
    const payload: DraftActionPayload = { code, amount };
    try {
      return await socket.timeout(ACTION_TIMEOUT_MS).emitWithAck(event, payload);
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
