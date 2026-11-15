import type { RejectionReason } from "./reasons.ts";

export type PlayerId = string;

export interface GameSettings {
  /** How long the opener has to make the opening offer. */
  readonly openTimeoutMs: number;
  /** The countdown that every opening offer and bid resets. */
  readonly bidTimeoutMs: number;
  /** A player with this many artists can't bid. */
  readonly lineupSize: number;
}

export interface LineupEntry {
  readonly artistId: string;
  readonly tier: number;
  /** What the player paid, in dollars. */
  readonly price: number;
}

export interface Player {
  /** Money left, in dollars. */
  readonly budget: number;
  readonly lineup: readonly LineupEntry[];
}

export type LotPhase = "opening" | "bidding";

export interface HighBid {
  readonly playerId: PlayerId;
  readonly amount: number;
}

export interface Lot {
  readonly artistId: string;
  readonly tier: number;
  readonly openerId: PlayerId;
  readonly phase: LotPhase;
  /** The opener's draft offer, submitted automatically at the open deadline. */
  readonly offerField: number;
  /** Set once the lot is open: the opening offer counts as the first bid. */
  readonly highBid?: HighBid;
  /** The open deadline during `opening`, then the bid deadline. Epoch ms. */
  readonly deadline: number;
}

/**
 * Plain, JSON-serializable data, so the server can broadcast it as-is.
 * Players are keyed by ID because the draft order (added with whole drafts)
 * refers to them by ID.
 */
export interface GameState {
  readonly settings: GameSettings;
  readonly players: Readonly<Record<PlayerId, Player>>;
  /** The lot up for auction, or `null` once it has been awarded. */
  readonly lot: Lot | null;
}

export type Action =
  | { readonly type: "setOffer"; readonly playerId: PlayerId; readonly amount: number }
  | { readonly type: "open"; readonly playerId: PlayerId; readonly amount: number }
  | { readonly type: "bid"; readonly playerId: PlayerId; readonly amount: number }
  | { readonly type: "tick" };

export type GameEvent =
  | { readonly type: "offerChanged"; readonly playerId: PlayerId; readonly amount: number }
  | {
      readonly type: "opened";
      readonly playerId: PlayerId;
      readonly amount: number;
      readonly deadline: number;
    }
  | {
      readonly type: "bidAccepted";
      readonly playerId: PlayerId;
      readonly amount: number;
      readonly deadline: number;
    }
  | {
      readonly type: "lotWon";
      readonly playerId: PlayerId;
      readonly artistId: string;
      readonly price: number;
    };

export type Check =
  { readonly ok: true } | { readonly ok: false; readonly reason: RejectionReason };

export type ApplyResult =
  | { readonly ok: true; readonly state: GameState; readonly events: readonly GameEvent[] }
  | { readonly ok: false; readonly reason: RejectionReason };
