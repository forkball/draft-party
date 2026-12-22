import type { DraftView } from "@draft/api";
import {
  canBid,
  canPass,
  canSkip,
  LINEUP_SIZE,
  lineupFor,
  minBid,
  minOpening,
  type DraftState,
  type LineupEntry,
  type PlayerId,
  type RejectionReason,
} from "@draft/game";

/**
 * A `DraftState` with the view's players and lot, for the rules that read only
 * those. The pool and the generator's state are empty, so it must never reach
 * code that picks the next lot: `bidCheck` makes sure of that.
 */
function asState(view: DraftView): DraftState {
  const { code: _code, artistsLeftByTier: _left, lot, ...rest } = view;
  return {
    ...rest,
    lot: lot && { ...lot, offerField: lot.offerField ?? 0 },
    pool: [],
    artists: {},
    rngState: 0,
  };
}

/**
 * What the server would say to this bid at server time `now`: `@draft/game`'s
 * `canBid` on the view.
 *
 * A lot past its deadline is the server's to settle, so it counts as closed
 * until the server's update arrives. `canBid` would settle it itself, but it
 * can't from a view: opening at the deadline needs the opener's offer field,
 * which only the opener sees, and starting the next lot needs the pool.
 */
export function bidCheck(
  view: DraftView,
  playerId: PlayerId,
  amount: number,
  now: number,
): "ok" | RejectionReason {
  if (!view.lot || now >= view.lot.deadline) return "lot_closed";
  return canBid(asState(view), playerId, amount, now);
}

/** What the server would say to a pass at server time `now`, like `bidCheck`. */
export function passCheck(
  view: DraftView,
  playerId: PlayerId,
  now: number,
): "ok" | RejectionReason {
  if (!view.lot || now >= view.lot.deadline) return "lot_closed";
  return canPass(asState(view), playerId, now);
}

/**
 * What the server would say to a skip at server time `now`, like `bidCheck`.
 * Skipping the last artist anywhere isn't allowed, so the state gets stand-ins
 * for the artists left: how many there are, not which ones.
 */
export function skipCheck(
  view: DraftView,
  playerId: PlayerId,
  now: number,
): "ok" | RejectionReason {
  if (!view.lot || now >= view.lot.deadline) return "lot_closed";
  const pool = view.artistsLeftByTier.map((left) => Array.from({ length: left }, () => ""));
  return canSkip({ ...asState(view), pool }, playerId, now);
}

/** A player's lineup as it's billed: by tier, then by price paid. */
export function lineupOf(view: DraftView, playerId: PlayerId): LineupEntry[] {
  return lineupFor(asState(view), playerId);
}

/**
 * Whether the opener has no auction to run, only the artist to claim for free (or
 * skip), because nobody else could bid: their lineups are full or they have no money.
 */
export function claimOnly(view: DraftView, playerId: PlayerId): boolean {
  return !Object.entries(view.players).some(
    ([id, player]) => id !== playerId && player.lineup.length < LINEUP_SIZE && player.budget > 0,
  );
}

/** The lowest opening offer this view's opener can make, as `@draft/game` has it. */
export function openingMinimum(view: DraftView): number {
  return view.lot ? minOpening(asState(view), view.lot) : 0;
}

/** Why a player is out of the current lot, as their card says it, if they are. */
export type OutOfLot = "Full" | "Passed" | "Skipped" | "Can't afford";

/** Why a player is out of the current lot, if they are. The high bidder never is. */
export function outOfLot(view: DraftView, playerId: PlayerId): OutOfLot | undefined {
  const player = view.players[playerId];
  if (!player) return undefined;
  if (player.lineup.length >= LINEUP_SIZE) return "Full";
  const lot = view.lot;
  if (!lot || playerId === lot.highBid?.playerId) return undefined;
  if (lot.passed.includes(playerId)) return "Passed";
  if (lot.skipped.includes(playerId)) return "Skipped";
  if (lot.phase === "bidding" && player.budget < minBid(lot)) return "Can't afford";
  return undefined;
}
