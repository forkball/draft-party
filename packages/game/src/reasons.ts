/** Every reason `apply` and `canBid` can reject an action with. */
export const REJECTION_REASONS = [
  "not_opener",
  "wrong_phase",
  "too_low",
  "over_budget",
  "already_high_bidder",
  "lineup_full",
  "lot_closed",
  // Input the rules can't trust, even if the caller validated it.
  "unknown_player",
  "invalid_amount",
] as const;

export type RejectionReason = (typeof REJECTION_REASONS)[number];
