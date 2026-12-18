// The shared test table for bid checks: one case for every answer `canBid` can
// give. `view.test.ts` checks that a view gives the same answer as the full
// state, and `BidPanel.test.ts` that the +$1 button follows it.
import type { PlayerId, RejectionReason } from "@draft/game";
import {
  ANA,
  BEN,
  fullLineup,
  holding,
  lotBreak,
  opening,
  passedOn,
  skippedThenOpened,
  type Moment,
} from "./draft.ts";

export interface BidCase {
  expected: "ok" | RejectionReason;
  build: () => Moment;
  viewer: PlayerId;
  amount: number;
}

// `not_opener` is only for offers and skips, and `last_artist` and `no_skips_left`
// only for skips:
// `canBid` never gives them.
export const BID_CASES: BidCase[] = [
  { expected: "ok", build: holding, viewer: BEN, amount: 4 },
  { expected: "wrong_phase", build: opening, viewer: BEN, amount: 1 },
  { expected: "too_low", build: holding, viewer: BEN, amount: 3 },
  { expected: "over_budget", build: holding, viewer: BEN, amount: 31 },
  { expected: "already_high_bidder", build: holding, viewer: ANA, amount: 4 },
  { expected: "lineup_full", build: fullLineup, viewer: ANA, amount: 3 },
  { expected: "lot_closed", build: lotBreak, viewer: ANA, amount: 1 },
  { expected: "unknown_player", build: holding, viewer: "p9", amount: 4 },
  { expected: "invalid_amount", build: holding, viewer: BEN, amount: 4.5 },
  { expected: "passed", build: passedOn, viewer: BEN, amount: 4 },
  { expected: "skipped", build: skippedThenOpened, viewer: ANA, amount: 2 },
];
