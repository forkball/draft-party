import type { RejectionReason, StartRejectionReason } from "./reasons.ts";
import type { TierOrder } from "./rules.ts";

export type PlayerId = string;

export interface GameSettings {
  /** How long the opener has to make the opening offer. */
  openTimeoutMs: number;
  /** The countdown that the opening offer and every bid reset. */
  bidTimeoutMs: number;
  /** The break between a lot ending and the next one starting. */
  lotBreakMs: number;
  /** Which end of the bill the draft starts from. */
  tierOrder: TierOrder;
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
  /** The opener's draft offer, submitted automatically at the open deadline. Starts at `minOpening`. */
  offerField: number;
  /**
   * The opening offer is the first high bid. Unset during the opening, and while
   * nobody has bid on an artist whose opener skipped.
   */
  highBid?: { playerId: PlayerId; amount: number };
  /** Who passed: out of this lot whatever happens next. */
  passed: PlayerId[];
  /**
   * Who skipped opening this artist: their opener, who is then out of the lot, like after
   * a pass. A list because lots saved while skips handed the opening on can have several.
   */
  skipped: PlayerId[];
  /** The open deadline, then the bid deadline. */
  deadline: number;
}

/** What the auction rules need: the players and the lot. `DraftState` extends it. */
export interface GameState {
  settings: GameSettings;
  players: Record<PlayerId, Player>;
  /** `null` between lots, and once the draft is complete. */
  lot: Lot | null;
}

/** An artist the draft can put up. `@draft/catalog`'s `Artist` has this shape. */
export interface PoolArtist {
  id: string;
  name: string;
  /** Bigger is more popular. Only the order matters. */
  popularity: number;
}

export interface DraftPlayer extends Player {
  name: string;
  /** How many more times they can skip opening. Starts at the room's `skipsPerPlayer`. */
  skipsLeft: number;
}

export type DraftPhase = "drafting" | "complete";

/** A lot of the current round that has ended: who won it, or `null` if nobody did. */
export interface RoundLot {
  artistId: string;
  playerId: PlayerId | null;
  price: number;
}

/** The round the draft is in: one tier's lots, as `roundTier` and `roundLength` have it. */
export interface DraftRound {
  /** 0 for the first round. */
  index: number;
  /** The round's lots that have ended, in order. The current lot isn't one yet. */
  results: RoundLot[];
}

/**
 * A whole draft: the auction of the current lot, plus everything that picks the
 * next one. Plain JSON, so the server can broadcast it as-is.
 */
export interface DraftState extends GameState {
  phase: DraftPhase;
  players: Record<PlayerId, DraftPlayer>;
  /** The draft order. Openers rotate through it. */
  order: PlayerId[];
  /** The unpicked artist IDs, by tier: `pool[0]` is tier 1, the headliners. */
  pool: string[][];
  /** Every artist in the draft, picked or not, so lineups can show names. */
  artists: Record<string, PoolArtist>;
  round: DraftRound;
  /** The current lot's opener, or the last one's, as an index into `order`. */
  openerIndex: number;
  /** When the next lot starts, during the break after a lot is won. */
  nextLotAt: number | null;
  /** The seeded random generator's state. The draft order and every pick come from it. */
  rngState: number;
}

export interface DraftOptions {
  players: { id: PlayerId; name: string }[];
  pool: PoolArtist[];
  /** Each one defaults to `AUCTION_SETTINGS`, and the break to `LOT_BREAK_MS`. */
  settings?: {
    budget?: number;
    openTimeoutMs?: number;
    bidTimeoutMs?: number;
    skipsPerPlayer?: number;
    lotBreakMs?: number;
    tierOrder?: TierOrder;
  };
  /** Seeds the random generator, as a 32-bit unsigned integer. */
  seed: number;
  now: number;
  /** For tests and replays only: an explicit draft order that skips the shuffle. */
  order?: PlayerId[];
}

export type Action =
  | PlayerAction
  | { type: "tick" }
  /**
   * The server restarted. A countdown that ran out, or nearly, while it was down
   * gets `graceMs` from now, so players can react before anything is awarded.
   */
  | { type: "resume"; graceMs: number };

export type PlayerAction =
  | { type: "setOffer"; playerId: PlayerId; amount: number }
  | { type: "open"; playerId: PlayerId; amount: number }
  | { type: "bid"; playerId: PlayerId; amount: number }
  | { type: "pass"; playerId: PlayerId }
  | { type: "skip"; playerId: PlayerId };

export type GameEvent =
  | { type: "offerChanged"; playerId: PlayerId; amount: number }
  | { type: "opened"; playerId: PlayerId; amount: number; deadline: number }
  | { type: "bidAccepted"; playerId: PlayerId; amount: number; deadline: number }
  | { type: "passed"; playerId: PlayerId }
  /** The opener skipped, and anyone else can bid until `deadline`. */
  | { type: "skipped"; playerId: PlayerId; deadline: number }
  /** The opener skipped and nobody bid, so nobody gets the artist. The break starts. */
  | { type: "lotDiscarded"; artistId: string }
  | { type: "lotWon"; playerId: PlayerId; artistId: string; price: number }
  | { type: "lotStarted"; artistId: string; tier: number; openerId: PlayerId; deadline: number }
  | { type: "draftCompleted" }
  /** The server restarted, and the current countdown, or the break, now ends at `deadline`. */
  | { type: "resumed"; deadline: number };

export type Result<S, R> = { ok: true; state: S; events: GameEvent[] } | { ok: false; reason: R };

export type ApplyResult<S extends GameState = DraftState> = Result<S, RejectionReason>;

export type StartResult = Result<DraftState, StartRejectionReason>;
