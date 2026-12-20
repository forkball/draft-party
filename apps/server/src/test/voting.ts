import { DEFAULT_ROOM_SETTINGS } from "@draft/api";
import { ballotFormat, type BallotFormat } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import { markRoomVoting } from "../db/queries/drafts.queries.ts";
import { createRoomService, type RoomService } from "../rooms/service.ts";
import { RoomEvents } from "../shared/room-events.ts";
import { createVotingService } from "../voting/service.ts";
import { testCatalog } from "./catalog.ts";

/**
 * Finishes a room's draft without playing it: readies everyone, starts it, gives each player in
 * `spent` one pick at that price, and moves the room to voting at
 * `completedAt`, as the room server does when the last lot is won. A real
 * draft fills every lineup; votes only need what each lineup cost. `format`
 * stands in for a room whose format was fixed under earlier rules. Voting opens
 * `namingMs` after the draft: at once unless a test is about naming.
 */
export async function finishDraft(
  pool: Pool,
  rooms: RoomService,
  {
    code,
    ownerId,
    spent,
    completedAt,
    format,
    namingMs = 0,
  }: {
    code: string;
    ownerId: string;
    /** What each player's lineup cost, by player ID. Players left out spent nothing. */
    spent: Record<string, number>;
    completedAt: number;
    format?: BallotFormat;
    namingMs?: number;
  },
): Promise<void> {
  await pool.query(
    "update room_players set ready = true where room_id = (select id from rooms where code = $1)",
    [code],
  );
  const started = await rooms.startDraft(code, ownerId);
  if (!started.ok) throw new Error(`startDraft ${code}: ${started.error}`);
  const { roomId } = started.value;
  const { rows: artists } = await pool.query<{ artist_id: string; tier: number }>(
    "select artist_id, tier from room_artists where room_id = $1 order by artist_id",
    [roomId],
  );
  for (const [index, [playerId, price]] of Object.entries(spent).entries()) {
    const artist = artists[index]!;
    await pool.query(
      `insert into lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
       values ($1, $2, $3, $4, $5, $6)`,
      [roomId, playerId, artist.artist_id, artist.tier, price, index + 1],
    );
  }
  const { rows } = await pool.query<{ players: number }>(
    "select count(*)::int as players from room_players where room_id = $1",
    [roomId],
  );
  await markRoomVoting.run(
    {
      id: roomId,
      ballot_format: format ?? ballotFormat(rows[0]!.players),
      draft_completed_at: new Date(completedAt),
      voting_opens_at: new Date(completedAt + namingMs),
      default_window_hours: DEFAULT_ROOM_SETTINGS.votingWindowHours,
    },
    pool,
  );
}

/** The room and voting services over the test catalog, for tests of finished drafts. */
export function votingServices(
  pool: Pool,
  clock: () => number,
  events = new RoomEvents(),
  catalog = testCatalog(),
) {
  return {
    rooms: createRoomService({ db: pool, events, catalog, clock }),
    voting: createVotingService({ db: pool, events, clock }),
  };
}
