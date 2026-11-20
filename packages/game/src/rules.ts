// The game's fixed numbers and the limits on what a room owner can change.
// `@draft/api` builds its settings schema from these.

/** A room holds 2–4 players. */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

/** The longest player name. It has to fit on a player card during the draft. */
export const DISPLAY_NAME_MAX = 12;

/** Every lineup has this many artists. A player with a full lineup can't bid. */
export const LINEUP_SIZE = 5;

/** Room settings for the auction: each player's budget in dollars, and the two countdowns. */
export const AUCTION_SETTINGS = {
  budget: { min: 5, max: 500, default: 30 },
  openTimeoutSec: { min: 5, max: 60, default: 15 },
  bidTimeoutSec: { min: 5, max: 60, default: 10 },
} as const;

/**
 * How many artists in a row can be dropped because everyone skipped them. After
 * that many, nobody can skip the next one: its first opener has to open it.
 */
export const MAX_DISCARDS_IN_A_ROW = 2;

/** The pool splits into this many popularity tiers, one per lineup slot. Tier 1 is the headliners. */
export const TIER_COUNT = 5;

/** Every tier needs at least this many artists per player, or the draft can't start. */
export const POOL_DEPTH_PER_PLAYER = 2;

/** The break between a lot being won and the next lot starting. */
export const LOT_BREAK_MS = 5_000;

/**
 * The longest break a server can set instead. Only the server sets it, not room
 * owners: the end-to-end tests shorten it so a whole draft runs in seconds.
 */
export const MAX_LOT_BREAK_MS = 60_000;
