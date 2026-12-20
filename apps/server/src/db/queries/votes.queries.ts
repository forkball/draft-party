/** Types generated for queries found in "src/db/queries/votes.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type DateOrString = Date | string;

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** 'ListLineups' parameters type */
export interface IListLineupsParams {
  room_id: string;
}

/** 'ListLineups' return type */
export interface IListLineupsResult {
  color: string;
  display_name: string;
  lineup_name: string | null;
  player_id: string;
  spent: number;
}

/** 'ListLineups' query type */
export interface IListLineupsQuery {
  params: IListLineupsParams;
  result: IListLineupsResult;
}

const listLineupsIR: any = {"usedParamSet":{"room_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":324,"b":332}]}],"statement":"-- Each player's lineup: its name and cost, in draft order. Spending breaks ties in the vote.\nSELECT rp.player_id, rp.display_name, rp.color, rp.lineup_name,\n  coalesce(sum(lp.price), 0) AS \"spent!\"\nFROM room_players rp\nLEFT JOIN lineup_picks lp ON lp.room_id = rp.room_id AND lp.player_id = rp.player_id\nWHERE rp.room_id = :room_id!\nGROUP BY rp.player_id, rp.display_name, rp.color, rp.lineup_name, rp.draft_position, rp.joined_at\nORDER BY rp.draft_position NULLS LAST, rp.joined_at, rp.player_id"};

/**
 * Query generated from SQL:
 * ```
 * -- Each player's lineup: its name and cost, in draft order. Spending breaks ties in the vote.
 * SELECT rp.player_id, rp.display_name, rp.color, rp.lineup_name,
 *   coalesce(sum(lp.price), 0) AS "spent!"
 * FROM room_players rp
 * LEFT JOIN lineup_picks lp ON lp.room_id = rp.room_id AND lp.player_id = rp.player_id
 * WHERE rp.room_id = :room_id!
 * GROUP BY rp.player_id, rp.display_name, rp.color, rp.lineup_name, rp.draft_position, rp.joined_at
 * ORDER BY rp.draft_position NULLS LAST, rp.joined_at, rp.player_id
 * ```
 */
export const listLineups = new PreparedQuery<IListLineupsParams,IListLineupsResult>(listLineupsIR);


/** 'FindBallot' parameters type */
export interface IFindBallotParams {
  room_id: string;
  voter_player_id: string;
}

/** 'FindBallot' return type */
export interface IFindBallotResult {
  created_at: Date;
  ranking: Json;
  voter_kind: string;
}

/** 'FindBallot' query type */
export interface IFindBallotQuery {
  params: IFindBallotParams;
  result: IFindBallotResult;
}

const findBallotIR: any = {"usedParamSet":{"room_id":true,"voter_player_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":68,"b":76}]},{"name":"voter_player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":100,"b":116}]}],"statement":"SELECT voter_kind, ranking, created_at\nFROM ballots\nWHERE room_id = :room_id! AND voter_player_id = :voter_player_id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT voter_kind, ranking, created_at
 * FROM ballots
 * WHERE room_id = :room_id! AND voter_player_id = :voter_player_id!
 * ```
 */
export const findBallot = new PreparedQuery<IFindBallotParams,IFindBallotResult>(findBallotIR);


/** 'InsertBallot' parameters type */
export interface IInsertBallotParams {
  created_at: DateOrString;
  ranking: Json;
  room_id: string;
  voter_kind: string;
  voter_player_id: string;
}

/** 'InsertBallot' return type */
export interface IInsertBallotResult {
  created_at: Date;
  ranking: Json;
  voter_kind: string;
}

/** 'InsertBallot' query type */
export interface IInsertBallotQuery {
  params: IInsertBallotParams;
  result: IInsertBallotResult;
}

const insertBallotIR: any = {"usedParamSet":{"room_id":true,"voter_player_id":true,"voter_kind":true,"ranking":true,"created_at":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":179,"b":187}]},{"name":"voter_player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":190,"b":206}]},{"name":"voter_kind","required":true,"transform":{"type":"scalar"},"locs":[{"a":209,"b":220}]},{"name":"ranking","required":true,"transform":{"type":"scalar"},"locs":[{"a":223,"b":231}]},{"name":"created_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":234,"b":245}]}],"statement":"-- Ballots are final: a second one from the same voter inserts nothing and returns no row.\nINSERT INTO ballots (room_id, voter_player_id, voter_kind, ranking, created_at)\nVALUES (:room_id!, :voter_player_id!, :voter_kind!, :ranking!, :created_at!)\nON CONFLICT (room_id, voter_player_id) DO NOTHING\nRETURNING voter_kind, ranking, created_at"};

/**
 * Query generated from SQL:
 * ```
 * -- Ballots are final: a second one from the same voter inserts nothing and returns no row.
 * INSERT INTO ballots (room_id, voter_player_id, voter_kind, ranking, created_at)
 * VALUES (:room_id!, :voter_player_id!, :voter_kind!, :ranking!, :created_at!)
 * ON CONFLICT (room_id, voter_player_id) DO NOTHING
 * RETURNING voter_kind, ranking, created_at
 * ```
 */
export const insertBallot = new PreparedQuery<IInsertBallotParams,IInsertBallotResult>(insertBallotIR);


/** 'FindAbstention' parameters type */
export interface IFindAbstentionParams {
  player_id: string;
  room_id: string;
}

/** 'FindAbstention' return type */
export interface IFindAbstentionResult {
  created_at: Date;
}

/** 'FindAbstention' query type */
export interface IFindAbstentionQuery {
  params: IFindAbstentionParams;
  result: IFindAbstentionResult;
}

const findAbstentionIR: any = {"usedParamSet":{"room_id":true,"player_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":51,"b":59}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":77,"b":87}]}],"statement":"SELECT created_at\nFROM abstentions\nWHERE room_id = :room_id! AND player_id = :player_id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT created_at
 * FROM abstentions
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * ```
 */
export const findAbstention = new PreparedQuery<IFindAbstentionParams,IFindAbstentionResult>(findAbstentionIR);


/** 'InsertAbstention' parameters type */
export interface IInsertAbstentionParams {
  created_at: DateOrString;
  player_id: string;
  room_id: string;
}

/** 'InsertAbstention' return type */
export type IInsertAbstentionResult = void;

/** 'InsertAbstention' query type */
export interface IInsertAbstentionQuery {
  params: IInsertAbstentionParams;
  result: IInsertAbstentionResult;
}

const insertAbstentionIR: any = {"usedParamSet":{"room_id":true,"player_id":true,"created_at":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":106,"b":114}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":117,"b":127}]},{"name":"created_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":130,"b":141}]}],"statement":"-- Abstaining again keeps the first one.\nINSERT INTO abstentions (room_id, player_id, created_at)\nVALUES (:room_id!, :player_id!, :created_at!)\nON CONFLICT (room_id, player_id) DO NOTHING"};

/**
 * Query generated from SQL:
 * ```
 * -- Abstaining again keeps the first one.
 * INSERT INTO abstentions (room_id, player_id, created_at)
 * VALUES (:room_id!, :player_id!, :created_at!)
 * ON CONFLICT (room_id, player_id) DO NOTHING
 * ```
 */
export const insertAbstention = new PreparedQuery<IInsertAbstentionParams,IInsertAbstentionResult>(insertAbstentionIR);


/** 'ListBallots' parameters type */
export interface IListBallotsParams {
  room_id: string;
}

/** 'ListBallots' return type */
export interface IListBallotsResult {
  ranking: Json;
  voter_kind: string;
  voter_player_id: string;
}

/** 'ListBallots' query type */
export interface IListBallotsQuery {
  params: IListBallotsParams;
  result: IListBallotsResult;
}

const listBallotsIR: any = {"usedParamSet":{"room_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":73,"b":81}]}],"statement":"SELECT voter_player_id, voter_kind, ranking\nFROM ballots\nWHERE room_id = :room_id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT voter_player_id, voter_kind, ranking
 * FROM ballots
 * WHERE room_id = :room_id!
 * ```
 */
export const listBallots = new PreparedQuery<IListBallotsParams,IListBallotsResult>(listBallotsIR);


/** 'CountBallots' parameters type */
export interface ICountBallotsParams {
  room_id: string;
}

/** 'CountBallots' return type */
export interface ICountBallotsResult {
  crowd: number;
  players: number;
}

/** 'CountBallots' query type */
export interface ICountBallotsQuery {
  params: ICountBallotsParams;
  result: ICountBallotsResult;
}

const countBallotsIR: any = {"usedParamSet":{"room_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":158,"b":166}]}],"statement":"SELECT\n  count(*) FILTER (WHERE voter_kind = 'player') AS \"players!\",\n  count(*) FILTER (WHERE voter_kind = 'crowd') AS \"crowd!\"\nFROM ballots\nWHERE room_id = :room_id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT
 *   count(*) FILTER (WHERE voter_kind = 'player') AS "players!",
 *   count(*) FILTER (WHERE voter_kind = 'crowd') AS "crowd!"
 * FROM ballots
 * WHERE room_id = :room_id!
 * ```
 */
export const countBallots = new PreparedQuery<ICountBallotsParams,ICountBallotsResult>(countBallotsIR);


/** 'CountPlayersDone' parameters type */
export interface ICountPlayersDoneParams {
  room_id: string;
}

/** 'CountPlayersDone' return type */
export interface ICountPlayersDoneResult {
  abstentions: number;
  ballots: number;
}

/** 'CountPlayersDone' query type */
export interface ICountPlayersDoneQuery {
  params: ICountPlayersDoneParams;
  result: ICountPlayersDoneResult;
}

const countPlayersDoneIR: any = {"usedParamSet":{"room_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":55,"b":63},{"a":159,"b":167}]}],"statement":"SELECT\n  (SELECT count(*) FROM ballots WHERE room_id = :room_id! AND voter_kind = 'player') AS \"ballots!\",\n  (SELECT count(*) FROM abstentions WHERE room_id = :room_id!) AS \"abstentions!\""};

/**
 * Query generated from SQL:
 * ```
 * SELECT
 *   (SELECT count(*) FROM ballots WHERE room_id = :room_id! AND voter_kind = 'player') AS "ballots!",
 *   (SELECT count(*) FROM abstentions WHERE room_id = :room_id!) AS "abstentions!"
 * ```
 */
export const countPlayersDone = new PreparedQuery<ICountPlayersDoneParams,ICountPlayersDoneResult>(countPlayersDoneIR);


/** 'UpdateVoting' parameters type */
export interface IUpdateVotingParams {
  id: string;
  settings: Json;
  voting_closes_at: DateOrString;
}

/** 'UpdateVoting' return type */
export interface IUpdateVotingResult {
  voting_ended_at: Date | null;
}

/** 'UpdateVoting' query type */
export interface IUpdateVotingQuery {
  params: IUpdateVotingParams;
  result: IUpdateVotingResult;
}

const updateVotingIR: any = {"usedParamSet":{"settings":true,"voting_closes_at":true,"id":true},"params":[{"name":"settings","required":true,"transform":{"type":"scalar"},"locs":[{"a":28,"b":37}]},{"name":"voting_closes_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":59,"b":76}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":89,"b":92}]}],"statement":"UPDATE rooms\nSET settings = :settings!, voting_closes_at = :voting_closes_at!\nWHERE id = :id!\nRETURNING voting_ended_at(rooms) AS voting_ended_at"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE rooms
 * SET settings = :settings!, voting_closes_at = :voting_closes_at!
 * WHERE id = :id!
 * RETURNING voting_ended_at(rooms) AS voting_ended_at
 * ```
 */
export const updateVoting = new PreparedQuery<IUpdateVotingParams,IUpdateVotingResult>(updateVotingIR);


/** 'CloseVoting' parameters type */
export interface ICloseVotingParams {
  id: string;
  voting_closed_at: DateOrString;
}

/** 'CloseVoting' return type */
export interface ICloseVotingResult {
  voting_ended_at: Date | null;
}

/** 'CloseVoting' query type */
export interface ICloseVotingQuery {
  params: ICloseVotingParams;
  result: ICloseVotingResult;
}

const closeVotingIR: any = {"usedParamSet":{"voting_closed_at":true,"id":true},"params":[{"name":"voting_closed_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":55,"b":72}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":85,"b":88}]}],"statement":"UPDATE rooms\nSET status = 'closed', voting_closed_at = :voting_closed_at!\nWHERE id = :id!\nRETURNING voting_ended_at(rooms) AS voting_ended_at"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE rooms
 * SET status = 'closed', voting_closed_at = :voting_closed_at!
 * WHERE id = :id!
 * RETURNING voting_ended_at(rooms) AS voting_ended_at
 * ```
 */
export const closeVoting = new PreparedQuery<ICloseVotingParams,ICloseVotingResult>(closeVotingIR);


/** 'ListFinishedRoomsForPlayer' parameters type */
export interface IListFinishedRoomsForPlayerParams {
  limit: number;
  now: DateOrString;
  player_id: string;
  since: DateOrString;
}

/** 'ListFinishedRoomsForPlayer' return type */
export interface IListFinishedRoomsForPlayerResult {
  ballot_format: string;
  code: string;
  ended_at: Date;
  id: string;
  player_count: number;
}

/** 'ListFinishedRoomsForPlayer' query type */
export interface IListFinishedRoomsForPlayerQuery {
  params: IListFinishedRoomsForPlayerParams;
  result: IListFinishedRoomsForPlayerResult;
}

const listFinishedRoomsForPlayerIR: any = {"usedParamSet":{"player_id":true,"now":true,"since":true,"limit":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":452,"b":462}]},{"name":"now","required":true,"transform":{"type":"scalar"},"locs":[{"a":521,"b":525}]},{"name":"since","required":true,"transform":{"type":"scalar"},"locs":[{"a":544,"b":550}]},{"name":"limit","required":true,"transform":{"type":"scalar"},"locs":[{"a":587,"b":593}]}],"statement":"-- The rooms a player is in whose vote ended after :since, most recently ended\n-- first: the rooms ListRoomsForPlayer leaves out (see voting_ended_at).\nSELECT r.id, r.code, r.ballot_format AS \"ballot_format!\", ended.at AS \"ended_at!\",\n  (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS \"player_count!\"\nFROM room_players me\nJOIN rooms r ON r.id = me.room_id\nCROSS JOIN LATERAL (SELECT voting_ended_at(r) AS at) ended\nWHERE me.player_id = :player_id!\n  AND r.status IN ('voting', 'closed')\n  AND ended.at <= :now!\n  AND ended.at > :since!\nORDER BY ended.at DESC, r.id\nLIMIT :limit!"};

/**
 * Query generated from SQL:
 * ```
 * -- The rooms a player is in whose vote ended after :since, most recently ended
 * -- first: the rooms ListRoomsForPlayer leaves out (see voting_ended_at).
 * SELECT r.id, r.code, r.ballot_format AS "ballot_format!", ended.at AS "ended_at!",
 *   (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS "player_count!"
 * FROM room_players me
 * JOIN rooms r ON r.id = me.room_id
 * CROSS JOIN LATERAL (SELECT voting_ended_at(r) AS at) ended
 * WHERE me.player_id = :player_id!
 *   AND r.status IN ('voting', 'closed')
 *   AND ended.at <= :now!
 *   AND ended.at > :since!
 * ORDER BY ended.at DESC, r.id
 * LIMIT :limit!
 * ```
 */
export const listFinishedRoomsForPlayer = new PreparedQuery<IListFinishedRoomsForPlayerParams,IListFinishedRoomsForPlayerResult>(listFinishedRoomsForPlayerIR);


