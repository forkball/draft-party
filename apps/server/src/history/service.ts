import type { HistoryResponse, HistoryRoom, PickOutcome } from "@draft/api";
import { compareBilling, tallyVotes, type Pick, type VoterKind } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import {
  listBallotsInRoomsOfPlayer,
  listDraftedRoomsForPlayer,
  listLineupsInRoomsOfPlayer,
  listPicksOfPlayer,
} from "../db/queries/history.queries.ts";
import { roomStatus } from "../voting/window.ts";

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
     * Every room the player drafted in, newest first, with their lineup and,
     * once each vote has ended, who won it. One query per kind of row, not per
     * room, since the list only grows.
     */
    async getHistory(playerId: string): Promise<HistoryResponse> {
      const params = { player_id: playerId };
      const [rooms, lineups, picks, ballots] = await Promise.all([
        listDraftedRoomsForPlayer.run(params, db),
        listLineupsInRoomsOfPlayer.run(params, db),
        listPicksOfPlayer.run(params, db),
        listBallotsInRoomsOfPlayer.run(params, db),
      ]);
      const lineupsByRoom = byRoom(lineups);
      const picksByRoom = byRoom(picks);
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

        let playersPick: PickOutcome | null = null;
        let crowdPick: PickOutcome | null = null;
        // Tallies only count once they're final, so a win can't be taken back.
        if (status === "closed") {
          const tally = tallyVotes(
            roomLineups,
            (ballotsByRoom.get(room.id) ?? []).map((ballot) => ({
              voterKind: ballot.voter_kind as VoterKind,
              ranking: ballot.ranking as string[],
            })),
          );
          const outcome = ({ winners }: Pick): PickOutcome => ({
            // Lineups are in draft order, so the winners are too.
            winners: roomLineups
              .filter((lineup) => winners.includes(lineup.playerId))
              .map((lineup) => lineup.displayName),
            youWon: winners.includes(playerId),
          });
          // With no ballots, the players' pick goes to the cheapest lineup, as
          // the home page's recent results say. Nobody would call that the
          // crowd's pick, so it needs at least one crowd ballot.
          playersPick = outcome(tally.players);
          if (tally.crowd.ballots > 0) crowdPick = outcome(tally.crowd);
        }

        return {
          code: room.code,
          draftedAt: room.draft_completed_at.toISOString(),
          status,
          players: roomLineups.map((lineup) => lineup.displayName),
          // The query only lists rooms the player is in.
          displayName: you?.displayName ?? "",
          spent: you?.spent ?? 0,
          lineup: (picksByRoom.get(room.id) ?? [])
            .map(({ artist_id, name, tier, price }) => ({ artistId: artist_id, name, tier, price }))
            .sort(compareBilling),
          playersPick,
          crowdPick,
        };
      });

      return {
        totals: {
          drafts: history.length,
          playersPickWins: history.filter((room) => room.playersPick?.youWon).length,
          crowdPickWins: history.filter((room) => room.crowdPick?.youWon).length,
        },
        rooms: history,
      };
    },
  };
}

export type HistoryService = ReturnType<typeof createHistoryService>;
