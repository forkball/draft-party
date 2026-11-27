import { DEFAULT_ROOM_SETTINGS, RoomSettingsSchema, type RoomSettings } from "@draft/api";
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
  voting_closes_at: Date | null;
  /** From the database's `voting_ended_at(rooms)`: see `VotingWindow`. */
  voting_ended_at: Date | null;
}

/**
 * Settings as stored, with defaults for any that are missing, so rooms created
 * before a setting existed still read correctly.
 */
export function readSettings(stored: unknown): RoomSettings {
  const values = typeof stored === "object" && stored !== null ? stored : {};
  return RoomSettingsSchema.parse({ ...DEFAULT_ROOM_SETTINGS, ...values });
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
