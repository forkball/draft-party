import type { PlayerColor, PlayerResults, ResultsResponse } from "@draft/api";
import { compareBilling } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import { listPicks } from "../db/queries/results.queries.ts";
import { findRoomByCode } from "../db/queries/rooms.queries.ts";
import { listLineups } from "../db/queries/votes.queries.ts";
import { readSettings } from "../db/rooms.ts";
import type { Result } from "../shared/result.ts";
import { anonymize } from "../voting/anonymous.ts";
import { roomStatus } from "../voting/window.ts";
import type { ResultsError } from "./errors.ts";

export interface ResultsServiceOptions {
  db: Pool;
  /** Epoch milliseconds. */
  clock: () => number;
}

/** The finished lineups: what each player won, spent and has left. */
export function createResultsService({ db, clock }: ResultsServiceOptions) {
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
      if (!room) return { ok: false, error: "room_not_found" };
      const status = roomStatus(room, clock());
      if (status !== "voting" && status !== "closed") {
        return { ok: false, error: "draft_not_finished" };
      }

      const settings = readSettings(room.settings);
      const lineups = await listLineups.run({ room_id: room.id }, db);
      const isPlayer = lineups.some((lineup) => lineup.player_id === viewerId);
      if (settings.votingAudience === "players" && !isPlayer) {
        return { ok: false, error: "not_a_player" };
      }

      const picks = await listPicks.run({ room_id: room.id }, db);
      const results: PlayerResults[] = lineups.map((lineup) => ({
        playerId: lineup.player_id,
        displayName: lineup.display_name,
        color: lineup.color as PlayerColor,
        spent: lineup.spent,
        remaining: settings.budget - lineup.spent,
        lineup: picks
          .filter((pick) => pick.player_id === lineup.player_id)
          .map(({ artist_id, name, tier, price }) => ({ artistId: artist_id, name, tier, price }))
          .sort(compareBilling),
      }));
      const anonymous = status === "voting" && !isPlayer;
      const players = anonymous ? anonymize(room.id, results) : results;
      return {
        ok: true,
        value: {
          code: room.code,
          status,
          votingAudience: settings.votingAudience,
          genres: settings.genres,
          decades: settings.decades,
          budget: settings.budget,
          anonymous,
          players,
        },
      };
    },
  };
}

export type ResultsService = ReturnType<typeof createResultsService>;
