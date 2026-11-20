/** Every reason `apply` and `canBid` can reject an action with. */
export const REJECTION_REASONS = [
  "not_opener",
  "wrong_phase",
  "too_low",
  "over_budget",
  "already_high_bidder",
  "lineup_full",
  "lot_closed",
  // A player who passed can't act again until someone else bids.
  "passed",
  // A player who folded is out of this lot for good.
  "folded",
  // Everyone else skipped this artist and no other artist is left, so the last
  // opener can't skip too.
  "last_artist",
  // The last MAX_DISCARDS_IN_A_ROW artists were all skipped by everyone, so the
  // last opener of this one can't skip too.
  "skip_limit",
  // Input the rules can't trust, even if the caller validated it.
  "unknown_player",
  "invalid_amount",
] as const;

export type RejectionReason = (typeof REJECTION_REASONS)[number];

/** Every reason `startDraft` can refuse to start a draft with. */
export const START_REJECTION_REASONS = [
  // Fewer than MIN_PLAYERS or more than MAX_PLAYERS, or a duplicate ID.
  "invalid_players",
  // `order` isn't a permutation of the players.
  "invalid_order",
  // A setting outside AUCTION_SETTINGS, or not a whole number.
  "invalid_settings",
  // A duplicate artist ID, or a popularity that isn't a finite number.
  "invalid_pool",
  // A tier with fewer than POOL_DEPTH_PER_PLAYER × players artists.
  "pool_too_small",
] as const;

export type StartRejectionReason = (typeof START_REJECTION_REASONS)[number];
