import {
  DECADES,
  DEFAULT_ROOM_SETTINGS,
  GENRES,
  RoomSettingsSchema,
  type PlayerColor,
  type RoomSettings,
} from "@draft/api";
import type { PoolClient } from "pg";
import { fail, type Result } from "../shared/result.ts";
import type { Pool } from "./pool.ts";
import { lockRoomByCode } from "./queries/rooms.queries.ts";
import { withTransaction } from "./transaction.ts";

/** The columns of a room's row that the services read. */
export interface RoomRow {
  id: string;
  code: string;
  owner_player_id: string;
  status: string;
  settings: unknown;
  created_at: Date;
  draft_completed_at: Date | null;
  /** Naming runs from the end of the draft until this. Set with the other two. */
  voting_opens_at: Date | null;
  voting_closes_at: Date | null;
  /** From the database's `voting_ended_at(rooms)`: see `VotingWindow`. */
  voting_ended_at: Date | null;
  /** Set when the draft ends, to one of `BallotFormat`'s values, which the column's check allows. */
  ballot_format: string | null;
}

/** A player in a room, from any query that reads their `room_players` row. */
export function playerOf(row: { player_id: string; display_name: string; color: string }): {
  playerId: string;
  displayName: string;
  color: PlayerColor;
} {
  return {
    playerId: row.player_id,
    displayName: row.display_name,
    color: row.color as PlayerColor,
  };
}

/** Where a fallback is reported: the logger of whatever asked, when it has one. */
export type SettingsWarn = (details: { setting: string; stored: unknown }, message: string) => void;

const SETTING_KEYS = Object.keys(DEFAULT_ROOM_SETTINGS) as (keyof RoomSettings)[];

/**
 * Settings as stored, read leniently. A stored room outlives the rules it was made under, so
 * one setting that is no longer valid (a removed genre or decade, a range that narrowed, a
 * renamed value) must not make the whole room unreadable. Setting by setting: a missing or
 * invalid value falls back to its default, a list keeps only the values that are still valid
 * and unknown keys are dropped. Requests stay strict (`RoomSettingsPatchSchema`).
 */
export function readSettings(stored: unknown, warn?: SettingsWarn): RoomSettings {
  const values: Record<string, unknown> =
    typeof stored === "object" && stored !== null && !Array.isArray(stored)
      ? (stored as Record<string, unknown>)
      : {};
  const read: Record<string, unknown> = {};
  for (const key of SETTING_KEYS) {
    if (!(key in values)) {
      // Created before the setting existed: not worth a warning.
      read[key] = DEFAULT_ROOM_SETTINGS[key];
      continue;
    }
    const original = values[key];
    let value = original;
    let filtered = false;
    if (Array.isArray(value) && (key === "genres" || key === "decades")) {
      const valid: readonly unknown[] = key === "genres" ? GENRES : DECADES;
      const kept: unknown[] = value.filter((item) => valid.includes(item));
      filtered = kept.length !== value.length;
      value = kept;
    }
    const parsed = RoomSettingsSchema.shape[key].safeParse(value);
    if (parsed.success) {
      read[key] = parsed.data;
      if (filtered) {
        warn?.(
          { setting: key, stored: original },
          "dropped invalid values from a stored room setting",
        );
      }
    } else {
      read[key] = DEFAULT_ROOM_SETTINGS[key];
      warn?.(
        { setting: key, stored: original },
        "fell back to the default for an invalid stored room setting",
      );
    }
  }
  return RoomSettingsSchema.parse(read);
}

/**
 * Runs `fn` in a transaction with the room's row locked, so changes to one room
 * run one at a time, or fails with room_not_found.
 */
export async function withLockedRoom<T, E extends string>(
  db: Pool,
  code: string,
  fn: (client: PoolClient, room: RoomRow) => Promise<Result<T, E>>,
): Promise<Result<T, E | "room_not_found">> {
  return withTransaction(db, async (client) => {
    const [room] = await lockRoomByCode.run({ code }, client);
    if (!room) return fail("room_not_found");
    return fn(client, room);
  });
}
