/** Types generated for queries found in "src/db/queries/results.sql" */
import { PreparedQuery } from "@pgtyped/runtime";

/** 'ListPicks' parameters type */
export interface IListPicksParams {
  room_id: string;
}

/** 'ListPicks' return type */
export interface IListPicksResult {
  artist_id: string;
  name: string;
  player_id: string;
  price: number;
  tier: number;
}

/** 'ListPicks' query type */
export interface IListPicksQuery {
  params: IListPicksParams;
  result: IListPicksResult;
}

const listPicksIR: any = {
  usedParamSet: { room_id: true },
  params: [
    { name: "room_id", required: true, transform: { type: "scalar" }, locs: [{ a: 253, b: 261 }] },
  ],
  statement:
    "-- Every artist won in a room's draft, with its name, for the lineups.\nSELECT lp.player_id, lp.artist_id, ra.name, lp.tier, lp.price\nFROM lineup_picks lp\nJOIN room_artists ra ON ra.room_id = lp.room_id AND ra.artist_id = lp.artist_id\nWHERE lp.room_id = :room_id!\nORDER BY lp.lot_number",
};

/**
 * Query generated from SQL:
 * ```
 * -- Every artist won in a room's draft, with its name, for the lineups.
 * SELECT lp.player_id, lp.artist_id, ra.name, lp.tier, lp.price
 * FROM lineup_picks lp
 * JOIN room_artists ra ON ra.room_id = lp.room_id AND ra.artist_id = lp.artist_id
 * WHERE lp.room_id = :room_id!
 * ORDER BY lp.lot_number
 * ```
 */
export const listPicks = new PreparedQuery<IListPicksParams, IListPicksResult>(listPicksIR);
