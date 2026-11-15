import type { RejectionReason } from "./reasons.ts";

export type PlayerId = string;

export interface GameSettings {
  /** How long the opener has to make the opening offer. */
  openTimeoutMs: number;
  /** The countdown that the opening offer and every bid reset. */
  bidTimeoutMs: number;
}

export interface LineupEntry {
  artistId: string;
  tier: number;
  price: number;
}

export interface Player {
  budget: number;
  lineup: LineupEntry[];
}

export type LotPhase = "opening" | "bidding";

export interface Lot {
  artistId: string;
  tier: number;
  openerId: PlayerId;
  phase: LotPhase;
  /** The opener's draft offer, submitted automatically at the open deadline. */
  offerField: number;
  /** Set when the lot opens: the opening offer is the first high bid. */
  highBid?: { playerId: PlayerId; amount: number };
  /** The open deadline, then the bid deadline. */
  deadline: number;
}

/** Plain JSON, so the server can broadcast it as-is. */
export interface GameState {
  settings: GameSettings;
  players: Record<PlayerId, Player>;
  /** `null` once the lot has been awarded. */
  lot: Lot | null;
}

export type Action =
  | { type: "setOffer"; playerId: PlayerId; amount: number }
  | { type: "open"; playerId: PlayerId; amount: number }
  | { type: "bid"; playerId: PlayerId; amount: number }
  | { type: "tick" };

export type GameEvent =
  | { type: "offerChanged"; playerId: PlayerId; amount: number }
  | { type: "opened"; playerId: PlayerId; amount: number; deadline: number }
  | { type: "bidAccepted"; playerId: PlayerId; amount: number; deadline: number }
  | { type: "lotWon"; playerId: PlayerId; artistId: string; price: number };

export type ApplyResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; reason: RejectionReason };
