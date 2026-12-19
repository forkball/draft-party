import {
  apply,
  AUCTION_SETTINGS,
  LOT_BREAK_MS,
  nextDeadline,
  roundTier,
  TIER_COUNT,
  TIERS,
  type DraftPlayer,
  type DraftState,
  type GameSettings,
  type Lot,
  type PlayerId,
  type TierOrder,
} from "@draft/game";
import { toDraftArtists, toDraftView } from "./view.ts";

/**
 * Reads a saved snapshot of a running draft, to pick it back up after a restart.
 * Throws if it isn't one. It dry-runs what a live room does with a state, so a
 * corrupt snapshot fails here, where it can be skipped, rather than in the room.
 */
export function readSnapshot(saved: unknown, now: number): DraftState {
  const snapshot = saved as DraftState;
  if (typeof snapshot !== "object" || snapshot === null || snapshot.phase !== "drafting") {
    throw new Error("the snapshot isn't a running draft");
  }
  // Snapshots saved before the break was a setting don't have it, ones saved
  // before skips were limited don't have each player's skips left, and ones saved
  // before the tier order was a setting started from the headliners. Ones saved
  // before rounds pick up in the round of the lot's tier, or else the tier the
  // draft had reached, as if it had just started.
  const savedSettings: Partial<GameSettings> = snapshot.settings;
  const tierOrder = savedSettings.tierOrder ?? "topDown";
  const players = Object.fromEntries(
    Object.entries(snapshot.players).map(([id, player]) => {
      const saved: Partial<DraftPlayer> = player;
      return [
        id,
        { ...player, skipsLeft: saved.skipsLeft ?? AUCTION_SETTINGS.skipsPerPlayer.default },
      ];
    }),
  );
  const state: DraftState = {
    ...snapshot,
    lot: snapshot.lot && withoutFolds(snapshot.lot),
    players,
    settings: {
      ...snapshot.settings,
      lotBreakMs: savedSettings.lotBreakMs ?? LOT_BREAK_MS,
      tierOrder,
    },
    round: (snapshot as Partial<DraftState>).round ?? {
      index: roundOf(snapshot, tierOrder),
      results: [],
    },
  };
  toDraftArtists(state);
  for (const playerId of state.order) {
    if (!state.players[playerId]) throw new Error(`the snapshot has no player ${playerId}`);
    toDraftView("", state, playerId);
  }
  const result = apply(state, { type: "resume", graceMs: 0 }, now);
  if (!result.ok) throw new Error(`the snapshot can't be resumed: ${result.reason}`);
  if (nextDeadline(result.state) === undefined) throw new Error("the snapshot has no deadline");
  return state;
}

/** The round a snapshot saved before rounds was in, by the old rule for picking the tier. */
function roundOf(snapshot: DraftState, tierOrder: TierOrder): number {
  const fewest = Math.min(...Object.values(snapshot.players).map((p) => p.lineup.length));
  if (!snapshot.lot) return Math.min(fewest, TIER_COUNT - 1);
  return TIERS.findIndex((_, index) => roundTier(tierOrder, index) === snapshot.lot!.tier);
}

/**
 * Lots saved while Fold was its own action list who folded separately. A pass
 * now does what a fold did, so both count as passes.
 */
function withoutFolds(lot: Lot): Lot {
  const { folded, ...rest } = lot as Lot & { folded?: PlayerId[] };
  if (!folded) return lot;
  return { ...rest, passed: [...new Set([...lot.passed, ...folded])] };
}
