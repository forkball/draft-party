import type { HistoryResponse, HistoryRoom, PickOutcome } from "@draft/api";
import { tallyVotes, type BallotFormat, type Standing } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import {
  listBallotsInRoomsOfPlayer,
  listDraftedRoomsForPlayer,
  listLineupsInRoomsOfPlayer,
} from "../db/queries/history.queries.ts";
import { readSettings } from "../db/rooms.ts";
import { roomStatus } from "../db/voting-window.ts";

export interface HistoryServiceOptions {
  db: Pool;
  /** Epoch milliseconds. */
  clock: () => number;
}

/** Group rows by room, keeping their order. */
function byRoom<T extends { room_id: string }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.room_id);
    if (group) group.push(row);
    else groups.set(row.room_id, [row]);
  }
  return groups;
}

/** A signed-in player's drafts across devices, and how their votes went. */
export function createHistoryService({ db, clock }: HistoryServiceOptions) {
  return {
    /**
     * Every room the player drafted in, newest first, with who played and,
     * once each vote has ended, who won it. One query per kind of row, not per
     * room, since the list only grows.
     */
    async getHistory(playerId: string): Promise<HistoryResponse> {
      const params = { player_id: playerId };
      const [rooms, lineups, ballots] = await Promise.all([
        listDraftedRoomsForPlayer.run(params, db),
        listLineupsInRoomsOfPlayer.run(params, db),
        listBallotsInRoomsOfPlayer.run(params, db),
      ]);
      const lineupsByRoom = byRoom(lineups);
      const ballotsByRoom = byRoom(ballots);
      const now = clock();

      const history = rooms.map((room): HistoryRoom => {
        const roomLineups = (lineupsByRoom.get(room.id) ?? []).map((row) => ({
          playerId: row.player_id,
          displayName: row.display_name,
          spent: row.spent,
        }));
        const you = roomLineups.find((lineup) => lineup.playerId === playerId);
        const status = roomStatus(room, now);

        let result: PickOutcome | null = null;
        // Tallies only count once they're final, so a win can't be taken back.
        if (status === "closed") {
          const tally = tallyVotes(
            // The column's check allows only the formats.
            room.ballot_format as BallotFormat,
            roomLineups,
            (ballotsByRoom.get(room.id) ?? []).map((ballot) => ({
              ranking: ballot.ranking as string[],
              voter: ballot.voter_player_id,
            })),
          );
          // With no ballots, every score is 0 and spend alone decides, as the
          // home page's recent results say.
          const { standings } = tally;
          const yours = standings.find((standing) => standing.playerId === playerId);
          if (yours) {
            const level = (s: Standing) => s.score === yours.score && s.spent === yours.spent;
            result = {
              place: standings.findIndex(level) + 1,
              tied: standings.filter(level).length > 1,
            };
          }
        }

        const { visibility, genres, decades } = readSettings(room.settings);
        return {
          code: room.code,
          visibility,
          genres,
          decades,
          draftedAt: room.draft_completed_at.toISOString(),
          status,
          players: roomLineups.map((lineup) => lineup.displayName),
          // The query only lists rooms the player is in.
          displayName: you?.displayName ?? "",
          result,
        };
      });

      return {
        totals: {
          drafts: history.length,
          wins: history.filter((room) => room.result?.place === 1).length,
        },
        rooms: history,
      };
    },
  };
}

export type HistoryService = ReturnType<typeof createHistoryService>;
