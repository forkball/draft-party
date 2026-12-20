// The game's fixed numbers and the limits on what a room owner can change.
// `@draft/api` builds its settings schema from these.

/** A room holds 2–8 players. */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;

/**
 * A new room's player limit. Below the cap because a full room takes a long draft, and so the
 * genres too small for 8 players are still on offer. Rooms saved before the limit was a
 * setting held 4, and get this too.
 */
export const DEFAULT_MAX_PLAYERS = 4;

/** The longest player name. It has to fit on a player card during the draft. */
export const DISPLAY_NAME_MAX = 12;

/** The longest name a player can give their lineup once the draft ends. It has a line of its own. */
export const LINEUP_NAME_MAX = 40;

/**
 * How long players have to name their lineups between the draft and the vote. Naming ends
 * sooner once every player has saved or skipped.
 */
export const NAMING_SEC = 60;

/**
 * From this many lineups, a ballot picks only the voter's favourite few instead of
 * ranking them all, which gets to be a chore in a big room.
 */
export const TOP_PICKS_FROM = 5;

/** How many lineups a top-picks ballot names, best first. */
export const TOP_PICKS = 3;

/** Every lineup has this many artists. A player with a full lineup can't bid. */
export const LINEUP_SIZE = 5;

/**
 * Room settings for the auction: each player's budget in dollars, the two countdowns, and
 * how many times each player can skip opening over a whole draft.
 */
export const AUCTION_SETTINGS = {
  budget: { min: 5, max: 500, default: 30 },
  openTimeoutSec: { min: 5, max: 60, default: 13 },
  bidTimeoutSec: { min: 5, max: 60, default: 10 },
  skipsPerPlayer: { min: 0, max: 10, default: 3 },
} as const;

/**
 * The lowest opening offer, so nobody wins an artist for free while anyone else wants them.
 * A broke opener, or one nobody else can bid against, opens at $0.
 */
export const MIN_OPENING = 1;

/** The pool splits into this many popularity tiers, one per lineup slot. Tier 1 is the headliners. */
export const TIER_COUNT = 5;

/**
 * Which end of the bill the draft starts from: `bottomUp` puts the last tier up first and
 * the top tier last, `topDown` the other way round.
 */
export const TIER_ORDERS = ["bottomUp", "topDown"] as const;
export type TierOrder = (typeof TIER_ORDERS)[number];
export const DEFAULT_TIER_ORDER: TierOrder = "bottomUp";

/**
 * A round puts up one tier's artists, at most one lot per player plus this many. Whoever hasn't
 * won one by then has an empty slot, so nobody can sit a round out waiting for the rest.
 */
export const ROUND_EXTRA_LOTS = 3;

/** The most lots a round puts up, for a draft of `players`. */
export function roundLength(players: number): number {
  return players + ROUND_EXTRA_LOTS;
}

/** The tier round `index` draws from: round 0 is the end of the bill the room starts from. */
export function roundTier(tierOrder: TierOrder, index: number): number {
  return tierOrder === "topDown" ? index + 1 : TIER_COUNT - index;
}

/** Every tier, 1 (the headliners) first. */
export const TIERS: readonly number[] = Array.from({ length: TIER_COUNT }, (_, i) => i + 1);

/** Every tier needs at least this many artists per player, or the draft can't start. */
export const POOL_DEPTH_PER_PLAYER = 2;

/**
 * The most players a pool of this many artists is enough for, up to `MAX_PLAYERS`. Tiers split
 * the pool evenly, so the smallest has `size / TIER_COUNT` artists, rounded down, and only the
 * size matters.
 */
export function maxPlayersForPoolSize(size: number): number {
  const smallestTier = Math.floor(size / TIER_COUNT);
  return Math.min(MAX_PLAYERS, Math.floor(smallestTier / POOL_DEPTH_PER_PLAYER));
}

/** How many artists each tier needs, for a full room to start a draft. */
export const MIN_TIER_SIZE = POOL_DEPTH_PER_PLAYER * MAX_PLAYERS;

/** The most players a pool has enough artists for, up to `MAX_PLAYERS`. */
export function maxPlayersFor(pool: readonly unknown[]): number {
  return maxPlayersForPoolSize(pool.length);
}

/** Whether every tier of a pool has enough artists for a full room, or for `players` if given. */
export function isDeepEnough(pool: readonly unknown[], players = MAX_PLAYERS): boolean {
  return maxPlayersFor(pool) >= players;
}

/** The break between a lot being won and the next lot starting. */
export const LOT_BREAK_MS = 3_000;

/**
 * The longest break a server can set instead. Only the server sets it, not room
 * owners: the end-to-end tests shorten it so a whole draft runs in seconds.
 */
export const MAX_LOT_BREAK_MS = 60_000;
