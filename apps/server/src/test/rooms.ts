import type { RoomStatus } from "@draft/api";
import type { Pool } from "../db/pool.ts";

/**
 * Moves a room out of the lobby (or back) without playing it, as starting the draft will.
 * A room past its draft gets a ranked vote, whoever is in it, that opened long ago.
 */
export function setRoomStatus(pool: Pool, code: string, status: RoomStatus) {
  return pool.query(
    // A closed room always has the time voting was closed (long ago, before the test clock).
    `update rooms set status = $2,
      voting_closed_at = case when $2 = 'closed' then timestamptz '2000-01-01' end,
      ballot_format = case when $2 in ('voting', 'closed') then 'ranked' end,
      voting_opens_at = case when $2 in ('voting', 'closed') then timestamptz '2000-01-01' end
    where code = $1`,
    [code, status],
  );
}
