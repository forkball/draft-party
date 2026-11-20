import { apply, LOT_BREAK_MS, nextDeadline, type DraftState, type GameSettings } from "@draft/game";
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
  // Snapshots saved before the break was a setting, or before the limit on
  // discards in a row, don't have them.
  const savedSettings: Partial<GameSettings> = snapshot.settings;
  const savedState: Partial<DraftState> = snapshot;
  const state: DraftState = {
    ...snapshot,
    discardsInARow: savedState.discardsInARow ?? 0,
    settings: { ...snapshot.settings, lotBreakMs: savedSettings.lotBreakMs ?? LOT_BREAK_MS },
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
