// The game's fixed numbers and the limits on what a room owner can change.
// `@draft/api` builds its settings schema from these.

/** A room holds 2–4 players. */
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;

/** Every lineup has this many artists. A player with a full lineup can't bid. */
export const LINEUP_SIZE = 5;

/** Room settings for the auction: each player's budget in dollars, and the two countdowns. */
export const AUCTION_SETTINGS = {
  budget: { min: 5, max: 500, default: 30 },
  openTimeoutSec: { min: 5, max: 60, default: 15 },
  bidTimeoutSec: { min: 5, max: 60, default: 10 },
} as const;
