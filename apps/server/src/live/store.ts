import { DEFAULT_ROOM_SETTINGS } from "@draft/api";
import {
  ballotFormat,
  NAMING_SEC,
  type Action,
  type DraftState,
  type GameEvent,
  type LineupEntry,
  type PlayerId,
} from "@draft/game";
import { toJson } from "../db/json.ts";
import type { Pool } from "../db/pool.ts";
import {
  insertLineupPicks,
  insertRoomEvent,
  markRoomVoting,
  selectRunningDrafts,
  updateRoomState,
} from "../db/queries/drafts.queries.ts";
import { withTransaction } from "../db/transaction.ts";

/** One saved step of a draft: an action, or a tick, and what it changed. */
export interface DraftChange {
  roomId: string;
  /** The new version: one more than the saved one it was made from. */
  version: number;
  action: Action;
  /** The time `apply` was called with, so the step can be replayed exactly. */
  now: number;
  state: DraftState;
  events: GameEvent[];
}

/** Where a live room saves each change before anyone hears about it. */
export interface DraftStore {
  /** Saves all of `change` or none of it. Throws if it can't. */
  save(change: DraftChange): Promise<void>;
}

/** The saved state wasn't the version the change was made from. */
export class StaleVersionError extends Error {
  constructor(roomId: string, version: number) {
    super(`room ${roomId} isn't at version ${version - 1}`);
  }
}

export interface LineupPick extends LineupEntry {
  playerId: PlayerId;
  /** 1 for the draft's first lot. */
  lotNumber: number;
}

/**
 * The lots won in `change`, from its `lotWon` events. A late tick can award more
 * than one, so each is numbered from how many lots were won before it.
 */
export function picksOf({ state, events }: Pick<DraftChange, "state" | "events">): LineupPick[] {
  const won = events.filter((event) => event.type === "lotWon");
  const total = Object.values(state.players).reduce((sum, p) => sum + p.lineup.length, 0);
  return won.map(({ playerId, artistId, price }, index) => {
    const entry = state.players[playerId]!.lineup.find((e) => e.artistId === artistId)!;
    return {
      playerId,
      artistId,
      tier: entry.tier,
      price,
      lotNumber: total - won.length + index + 1,
    };
  });
}

/**
 * Saves changes to Postgres, in one transaction each: the new state (checked
 * against the version it was made from), the event log entry, the lineup picks,
 * and, when the draft completes, the room's move to voting, which opens the
 * voting window.
 */
export function createDraftStore(db: Pool): DraftStore {
  return {
    async save(change) {
      const { roomId: room_id, version, action, now, state, events } = change;
      await withTransaction(db, async (client) => {
        const updated = await updateRoomState.run(
          { room_id, version, expected_version: version - 1, state: toJson(state) },
          client,
        );
        if (updated.length === 0) throw new StaleVersionError(room_id, version);
        // Enough to replay the draft: `draftStarted`'s options, then each action at its `now`.
        await insertRoomEvent.run(
          { room_id, version, type: action.type, payload: toJson({ action, now, events }) },
          client,
        );
        const picks = picksOf(change);
        if (picks.length > 0) {
          await insertLineupPicks.run(
            {
              picks: picks.map((pick) => ({
                room_id,
                player_id: pick.playerId,
                artist_id: pick.artistId,
                tier: pick.tier,
                price: pick.price,
                lot_number: pick.lotNumber,
              })),
            },
            client,
          );
        }
        if (events.some((event) => event.type === "draftCompleted")) {
          await markRoomVoting.run(
            {
              id: room_id,
              ballot_format: ballotFormat(Object.keys(state.players).length),
              draft_completed_at: new Date(now),
              voting_opens_at: new Date(now + NAMING_SEC * 1000),
              default_window_hours: DEFAULT_ROOM_SETTINGS.votingWindowHours,
            },
            client,
          );
        }
      });
    },
  };
}

/** A draft in progress as it was last saved. */
export interface SavedDraft {
  roomId: string;
  code: string;
  version: number;
  /** As saved, unchecked: a snapshot can be corrupt. */
  state: unknown;
}

/** Every draft in progress, oldest first, to pick back up after a restart. */
export async function loadRunningDrafts(db: Pool): Promise<SavedDraft[]> {
  const rows = await selectRunningDrafts.run(undefined, db);
  return rows.map(({ room_id, code, version, state }) => ({
    roomId: room_id,
    code,
    version,
    state,
  }));
}
