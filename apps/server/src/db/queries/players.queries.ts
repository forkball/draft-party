/** Types generated for queries found in "src/db/queries/players.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'ListPlayers' parameters type */
export interface IListPlayersParams {
  room_id: string;
}

/** 'ListPlayers' return type */
export interface IListPlayersResult {
  color: string;
  display_name: string;
  joined_at: Date;
  player_id: string;
  ready: boolean;
}

/** 'ListPlayers' query type */
export interface IListPlayersQuery {
  params: IListPlayersParams;
  result: IListPlayersResult;
}

const listPlayersIR: any = {"usedParamSet":{"room_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":90,"b":98}]}],"statement":"SELECT player_id, display_name, color, joined_at, ready\nFROM room_players\nWHERE room_id = :room_id!\nORDER BY joined_at, player_id"};

/**
 * Query generated from SQL:
 * ```
 * SELECT player_id, display_name, color, joined_at, ready
 * FROM room_players
 * WHERE room_id = :room_id!
 * ORDER BY joined_at, player_id
 * ```
 */
export const listPlayers = new PreparedQuery<IListPlayersParams,IListPlayersResult>(listPlayersIR);


/** 'InsertPlayer' parameters type */
export interface IInsertPlayerParams {
  color: string;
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

const insertPlayerIR: any = {"usedParamSet":{"room_id":true,"player_id":true,"display_name":true,"color":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":75,"b":83}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":86,"b":96}]},{"name":"display_name","required":true,"transform":{"type":"scalar"},"locs":[{"a":99,"b":112}]},{"name":"color","required":true,"transform":{"type":"scalar"},"locs":[{"a":115,"b":121}]}],"statement":"INSERT INTO room_players (room_id, player_id, display_name, color)\nVALUES (:room_id!, :player_id!, :display_name!, :color!)"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_players (room_id, player_id, display_name, color)
 * VALUES (:room_id!, :player_id!, :display_name!, :color!)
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


/** 'SetPlayerReady' parameters type */
export interface ISetPlayerReadyParams {
  player_id: string;
  ready: boolean;
  room_id: string;
}

/** 'SetPlayerReady' return type */
export interface ISetPlayerReadyResult {
  player_id: string;
}

/** 'SetPlayerReady' query type */
export interface ISetPlayerReadyQuery {
  params: ISetPlayerReadyParams;
  result: ISetPlayerReadyResult;
}

const setPlayerReadyIR: any = {"usedParamSet":{"ready":true,"room_id":true,"player_id":true},"params":[{"name":"ready","required":true,"transform":{"type":"scalar"},"locs":[{"a":32,"b":38}]},{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":56,"b":64}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":82,"b":92}]}],"statement":"UPDATE room_players\nSET ready = :ready!\nWHERE room_id = :room_id! AND player_id = :player_id!\nRETURNING player_id"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE room_players
 * SET ready = :ready!
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * RETURNING player_id
 * ```
 */
export const setPlayerReady = new PreparedQuery<ISetPlayerReadyParams,ISetPlayerReadyResult>(setPlayerReadyIR);


/** 'ClearReady' parameters type */
export interface IClearReadyParams {
  room_id: string;
}

/** 'ClearReady' return type */
export type IClearReadyResult = void;

/** 'ClearReady' query type */
export interface IClearReadyQuery {
  params: IClearReadyParams;
  result: IClearReadyResult;
}

const clearReadyIR: any = {"usedParamSet":{"room_id":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":128,"b":136}]}],"statement":"-- After the owner changes a setting, so everyone agrees to the new ones.\nUPDATE room_players\nSET ready = false\nWHERE room_id = :room_id!"};

/**
 * Query generated from SQL:
 * ```
 * -- After the owner changes a setting, so everyone agrees to the new ones.
 * UPDATE room_players
 * SET ready = false
 * WHERE room_id = :room_id!
 * ```
 */
export const clearReady = new PreparedQuery<IClearReadyParams,IClearReadyResult>(clearReadyIR);


/** 'SetPlayerColor' parameters type */
export interface ISetPlayerColorParams {
  color: string;
  player_id: string;
  room_id: string;
}

/** 'SetPlayerColor' return type */
export interface ISetPlayerColorResult {
  player_id: string;
}

/** 'SetPlayerColor' query type */
export interface ISetPlayerColorQuery {
  params: ISetPlayerColorParams;
  result: ISetPlayerColorResult;
}

const setPlayerColorIR: any = {"usedParamSet":{"color":true,"room_id":true,"player_id":true},"params":[{"name":"color","required":true,"transform":{"type":"scalar"},"locs":[{"a":32,"b":38}]},{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":56,"b":64}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":82,"b":92}]}],"statement":"UPDATE room_players\nSET color = :color!\nWHERE room_id = :room_id! AND player_id = :player_id!\nRETURNING player_id"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE room_players
 * SET color = :color!
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * RETURNING player_id
 * ```
 */
export const setPlayerColor = new PreparedQuery<ISetPlayerColorParams,ISetPlayerColorResult>(setPlayerColorIR);


