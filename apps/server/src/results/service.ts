import {
  HOUR_MS,
  type NameLineupResponse,
  type PlayerResults,
  type ResultsResponse,
} from "@draft/api";
import { anonymize, compareBilling, hidesNames } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import { openVoting, setLineupName } from "../db/queries/players.queries.ts";
import { listPicks } from "../db/queries/results.queries.ts";
import { findRoomByCode } from "../db/queries/rooms.queries.ts";
import { listLineups } from "../db/queries/votes.queries.ts";
import { playerOf, readSettings, withLockedRoom } from "../db/rooms.ts";
import type { RoomEvents } from "../shared/room-events.ts";
import { fail, ok, type Result } from "../shared/result.ts";
import { roomStatus } from "../db/voting-window.ts";
import type { ResultsError } from "./errors.ts";

export interface ResultsServiceOptions {
  db: Pool;
  events: RoomEvents;
  /** Epoch milliseconds. */
  clock: () => number;
}

/** The finished lineups: what each player won, spent and has left, and what they named them. */
export function createResultsService({ db, events, clock }: ResultsServiceOptions) {
  return {
    /**
     * Every lineup, once the draft has finished. In rooms where only the players
     * vote, only the players can see them, the same audience as the vote. Anyone
     * else sees them without the players' names until voting closes.
     */
    async getResults(
      code: string,
      viewerId: string | null,
    ): Promise<Result<ResultsResponse, ResultsError>> {
      const [room] = await findRoomByCode.run({ code }, db);
      if (!room) return fail("room_not_found");
      const now = clock();
      const status = roomStatus(room, now);
      if (status !== "voting" && status !== "closed") {
        return fail("draft_not_finished");
      }

      const settings = readSettings(room.settings);
      const lineups = await listLineups.run({ room_id: room.id }, db);
      const isPlayer = lineups.some((lineup) => lineup.player_id === viewerId);
      if (settings.votingAudience === "players" && !isPlayer) {
        return fail("not_a_player");
      }

      const picks = await listPicks.run({ room_id: room.id }, db);
      const results: PlayerResults[] = lineups.map((lineup) => ({
        ...playerOf(lineup),
        lineupName: lineup.lineup_name,
        spent: lineup.spent,
        remaining: settings.budget - lineup.spent,
        lineup: picks
          .filter((pick) => pick.player_id === lineup.player_id)
          .map(({ artist_id, name, tier, price }) => ({ artistId: artist_id, name, tier, price }))
          .sort(compareBilling),
      }));
      const anonymous = hidesNames({ votingOpen: status === "voting", isPlayer });
      const players = anonymous ? anonymize(room.id, results) : results;
      return ok({
        code: room.code,
        status,
        votingAudience: settings.votingAudience,
        genres: settings.genres,
        decades: settings.decades,
        budget: settings.budget,
        anonymous,
        naming: status === "voting" && now < room.voting_opens_at!.getTime(),
        players,
      });
    },

    /**
     * Names the player's lineup, or skips naming it with `null`. Players only, while naming
     * is open, between the draft and the vote: the name is part of the lineup's pitch, so
     * it's fixed before anyone votes. Once every player has named theirs or skipped,
     * voting opens at once, and its window counts from then.
     */
    async nameLineup(
      code: string,
      playerId: string,
      lineupName: string | null,
    ): Promise<Result<NameLineupResponse, ResultsError>> {
      const result = await withLockedRoom<NameLineupResponse, ResultsError>(
        db,
        code,
        async (client, room) => {
          const now = clock();
          const status = roomStatus(room, now);
          if (status !== "voting" && status !== "closed") return fail("draft_not_finished");
          if (status === "closed" || now >= room.voting_opens_at!.getTime()) {
            return fail("naming_closed");
          }
          const [row] = await setLineupName.run(
            { room_id: room.id, player_id: playerId, lineup_name: lineupName, now: new Date(now) },
            client,
          );
          if (!row) return fail("not_a_player");
          if (row.waiting === 0) {
            const { votingWindowHours } = readSettings(room.settings);
            await openVoting.run(
              {
                id: room.id,
                voting_opens_at: new Date(now),
                voting_closes_at: new Date(now + votingWindowHours * HOUR_MS),
              },
              client,
            );
          }
          return ok({ lineupName: row.lineup_name });
        },
      );
      // The ballot carries the names and when voting opens, so the vote page's watchers read it again.
      if (result.ok) events.emit("votesChanged", code);
      return result;
    },
  };
}

export type ResultsService = ReturnType<typeof createResultsService>;
