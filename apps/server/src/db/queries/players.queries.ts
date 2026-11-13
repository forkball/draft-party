/** Types generated for queries found in "src/db/queries/players.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'ListPlayers' parameters type */
export interface IListPlayersParams {
  room_id: string;
}

/** 'ListPlayers' return type */
export interface IListPlayersResult {
  display_name: string;
  joined_at: Date;
  player_id: string;
}

/** 'ListPlayers' query type */
export interface IListPlayersQuery {
  params: IListPlayersParams;
  result: IListPlayersResult;
}

const listPlayersIR: any = {"usedParamSet":{"room_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":76,"b":84}]}],"statement":"SELECT player_id, display_name, joined_at\nFROM room_players\nWHERE room_id = :room_id!\nORDER BY joined_at, player_id"};

/**
 * Query generated from SQL:
 * ```
 * SELECT player_id, display_name, joined_at
 * FROM room_players
 * WHERE room_id = :room_id!
 * ORDER BY joined_at, player_id
 * ```
 */
export const listPlayers = new PreparedQuery<IListPlayersParams,IListPlayersResult>(listPlayersIR);


/** 'InsertPlayer' parameters type */
export interface IInsertPlayerParams {
  display_name: string;
  player_id: string;
  room_id: string;
}

/** 'InsertPlayer' return type */
export type IInsertPlayerResult = void;

/** 'InsertPlayer' query type */
export interface IInsertPlayerQuery {
  params: IInsertPlayerParams;
  result: IInsertPlayerResult;
}

const insertPlayerIR: any = {"usedParamSet":{"room_id":true,"player_id":true,"display_name":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":68,"b":76}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":79,"b":89}]},{"name":"display_name","required":true,"transform":{"type":"scalar"},"locs":[{"a":92,"b":105}]}],"statement":"INSERT INTO room_players (room_id, player_id, display_name)\nVALUES (:room_id!, :player_id!, :display_name!)"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_players (room_id, player_id, display_name)
 * VALUES (:room_id!, :player_id!, :display_name!)
 * ```
 */
export const insertPlayer = new PreparedQuery<IInsertPlayerParams,IInsertPlayerResult>(insertPlayerIR);


/** 'DeletePlayer' parameters type */
export interface IDeletePlayerParams {
  player_id: string;
  room_id: string;
}

/** 'DeletePlayer' return type */
export interface IDeletePlayerResult {
  player_id: string;
}

/** 'DeletePlayer' query type */
export interface IDeletePlayerQuery {
  params: IDeletePlayerParams;
  result: IDeletePlayerResult;
}

const deletePlayerIR: any = {"usedParamSet":{"room_id":true,"player_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":41,"b":49}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":67,"b":77}]}],"statement":"DELETE FROM room_players\nWHERE room_id = :room_id! AND player_id = :player_id!\nRETURNING player_id"};

/**
 * Query generated from SQL:
 * ```
 * DELETE FROM room_players
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * RETURNING player_id
 * ```
 */
export const deletePlayer = new PreparedQuery<IDeletePlayerParams,IDeletePlayerResult>(deletePlayerIR);


