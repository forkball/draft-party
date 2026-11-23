/** Types generated for queries found in "src/db/queries/history.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** 'ListDraftedRoomsForPlayer' parameters type */
export interface IListDraftedRoomsForPlayerParams {
  player_id: string;
}

/** 'ListDraftedRoomsForPlayer' return type */
export interface IListDraftedRoomsForPlayerResult {
  code: string;
  draft_completed_at: Date;
  id: string;
  settings: Json;
  status: string;
  voting_closed_at: Date | null;
  voting_closes_at: Date | null;
}

/** 'ListDraftedRoomsForPlayer' query type */
export interface IListDraftedRoomsForPlayerQuery {
  params: IListDraftedRoomsForPlayerParams;
  result: IListDraftedRoomsForPlayerResult;
}

const listDraftedRoomsForPlayerIR: any = {"usedParamSet":{"player_id":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":355,"b":365}]}],"statement":"-- Every room the player drafted in, newest draft first. A cancelled draft\n-- deletes its room, so every room past 'drafting' has finished lineups.\nSELECT r.id, r.code, r.status, r.settings,\n  r.draft_completed_at AS \"draft_completed_at!\", r.voting_closes_at, r.voting_closed_at\nFROM room_players me\nJOIN rooms r ON r.id = me.room_id\nWHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')\nORDER BY r.draft_completed_at DESC, r.id"};

/**
 * Query generated from SQL:
 * ```
 * -- Every room the player drafted in, newest draft first. A cancelled draft
 * -- deletes its room, so every room past 'drafting' has finished lineups.
 * SELECT r.id, r.code, r.status, r.settings,
 *   r.draft_completed_at AS "draft_completed_at!", r.voting_closes_at, r.voting_closed_at
 * FROM room_players me
 * JOIN rooms r ON r.id = me.room_id
 * WHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')
 * ORDER BY r.draft_completed_at DESC, r.id
 * ```
 */
export const listDraftedRoomsForPlayer = new PreparedQuery<IListDraftedRoomsForPlayerParams,IListDraftedRoomsForPlayerResult>(listDraftedRoomsForPlayerIR);


/** 'ListLineupsInRoomsOfPlayer' parameters type */
export interface IListLineupsInRoomsOfPlayerParams {
  player_id: string;
}

/** 'ListLineupsInRoomsOfPlayer' return type */
export interface IListLineupsInRoomsOfPlayerResult {
  display_name: string;
  player_id: string;
  room_id: string;
  spent: number;
}

/** 'ListLineupsInRoomsOfPlayer' query type */
export interface IListLineupsInRoomsOfPlayerQuery {
  params: IListLineupsInRoomsOfPlayerParams;
  result: IListLineupsInRoomsOfPlayerResult;
}

const listLineupsInRoomsOfPlayerIR: any = {"usedParamSet":{"player_id":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":443,"b":453}]}],"statement":"-- Every lineup in the rooms ListDraftedRoomsForPlayer lists, with what it cost,\n-- in each room's draft order, the same order as ListLineups.\nSELECT rp.room_id, rp.player_id, rp.display_name,\n  coalesce(sum(lp.price), 0) AS \"spent!\"\nFROM room_players me\nJOIN rooms r ON r.id = me.room_id\nJOIN room_players rp ON rp.room_id = me.room_id\nLEFT JOIN lineup_picks lp ON lp.room_id = rp.room_id AND lp.player_id = rp.player_id\nWHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')\nGROUP BY rp.room_id, rp.player_id, rp.display_name, rp.draft_position, rp.joined_at\nORDER BY rp.room_id, rp.draft_position NULLS LAST, rp.joined_at, rp.player_id"};

/**
 * Query generated from SQL:
 * ```
 * -- Every lineup in the rooms ListDraftedRoomsForPlayer lists, with what it cost,
 * -- in each room's draft order, the same order as ListLineups.
 * SELECT rp.room_id, rp.player_id, rp.display_name,
 *   coalesce(sum(lp.price), 0) AS "spent!"
 * FROM room_players me
 * JOIN rooms r ON r.id = me.room_id
 * JOIN room_players rp ON rp.room_id = me.room_id
 * LEFT JOIN lineup_picks lp ON lp.room_id = rp.room_id AND lp.player_id = rp.player_id
 * WHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')
 * GROUP BY rp.room_id, rp.player_id, rp.display_name, rp.draft_position, rp.joined_at
 * ORDER BY rp.room_id, rp.draft_position NULLS LAST, rp.joined_at, rp.player_id
 * ```
 */
export const listLineupsInRoomsOfPlayer = new PreparedQuery<IListLineupsInRoomsOfPlayerParams,IListLineupsInRoomsOfPlayerResult>(listLineupsInRoomsOfPlayerIR);


/** 'ListPicksOfPlayer' parameters type */
export interface IListPicksOfPlayerParams {
  player_id: string;
}

/** 'ListPicksOfPlayer' return type */
export interface IListPicksOfPlayerResult {
  artist_id: string;
  name: string;
  price: number;
  room_id: string;
  tier: number;
}

/** 'ListPicksOfPlayer' query type */
export interface IListPicksOfPlayerQuery {
  params: IListPicksOfPlayerParams;
  result: IListPicksOfPlayerResult;
}

const listPicksOfPlayerIR: any = {"usedParamSet":{"player_id":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":280,"b":290}]}],"statement":"-- The artists the player won in those rooms, with their names.\nSELECT lp.room_id, lp.artist_id, ra.name, lp.tier, lp.price\nFROM lineup_picks lp\nJOIN rooms r ON r.id = lp.room_id\nJOIN room_artists ra ON ra.room_id = lp.room_id AND ra.artist_id = lp.artist_id\nWHERE lp.player_id = :player_id! AND r.status IN ('voting', 'closed')\nORDER BY lp.lot_number"};

/**
 * Query generated from SQL:
 * ```
 * -- The artists the player won in those rooms, with their names.
 * SELECT lp.room_id, lp.artist_id, ra.name, lp.tier, lp.price
 * FROM lineup_picks lp
 * JOIN rooms r ON r.id = lp.room_id
 * JOIN room_artists ra ON ra.room_id = lp.room_id AND ra.artist_id = lp.artist_id
 * WHERE lp.player_id = :player_id! AND r.status IN ('voting', 'closed')
 * ORDER BY lp.lot_number
 * ```
 */
export const listPicksOfPlayer = new PreparedQuery<IListPicksOfPlayerParams,IListPicksOfPlayerResult>(listPicksOfPlayerIR);


/** 'ListBallotsInRoomsOfPlayer' parameters type */
export interface IListBallotsInRoomsOfPlayerParams {
  player_id: string;
}

/** 'ListBallotsInRoomsOfPlayer' return type */
export interface IListBallotsInRoomsOfPlayerResult {
  ranking: Json;
  room_id: string;
  voter_kind: string;
}

/** 'ListBallotsInRoomsOfPlayer' query type */
export interface IListBallotsInRoomsOfPlayerQuery {
  params: IListBallotsInRoomsOfPlayerParams;
  result: IListBallotsInRoomsOfPlayerResult;
}

const listBallotsInRoomsOfPlayerIR: any = {"usedParamSet":{"player_id":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":208,"b":218}]}],"statement":"-- Every ballot in those rooms, for the tallies.\nSELECT b.room_id, b.voter_kind, b.ranking\nFROM room_players me\nJOIN rooms r ON r.id = me.room_id\nJOIN ballots b ON b.room_id = me.room_id\nWHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')"};

/**
 * Query generated from SQL:
 * ```
 * -- Every ballot in those rooms, for the tallies.
 * SELECT b.room_id, b.voter_kind, b.ranking
 * FROM room_players me
 * JOIN rooms r ON r.id = me.room_id
 * JOIN ballots b ON b.room_id = me.room_id
 * WHERE me.player_id = :player_id! AND r.status IN ('voting', 'closed')
 * ```
 */
export const listBallotsInRoomsOfPlayer = new PreparedQuery<IListBallotsInRoomsOfPlayerParams,IListBallotsInRoomsOfPlayerResult>(listBallotsInRoomsOfPlayerIR);


