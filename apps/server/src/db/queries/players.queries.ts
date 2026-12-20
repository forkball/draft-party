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


/** 'UpdateRoomPlayer' parameters type */
export interface IUpdateRoomPlayerParams {
  color?: string | null | void;
  player_id: string;
  ready?: boolean | null | void;
  room_id: string;
}

/** 'UpdateRoomPlayer' return type */
export interface IUpdateRoomPlayerResult {
  player_id: string;
}

/** 'UpdateRoomPlayer' query type */
export interface IUpdateRoomPlayerQuery {
  params: IUpdateRoomPlayerParams;
  result: IUpdateRoomPlayerResult;
}

const updateRoomPlayerIR: any = {"usedParamSet":{"ready":true,"color":true,"room_id":true,"player_id":true},"params":[{"name":"ready","required":false,"transform":{"type":"scalar"},"locs":[{"a":136,"b":141}]},{"name":"color","required":false,"transform":{"type":"scalar"},"locs":[{"a":169,"b":174}]},{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":200,"b":208}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":226,"b":236}]}],"statement":"-- Each of ready and color changes only when given. No row back means they're not in the room.\nUPDATE room_players\nSET ready = coalesce(:ready, ready), color = coalesce(:color, color)\nWHERE room_id = :room_id! AND player_id = :player_id!\nRETURNING player_id"};

/**
 * Query generated from SQL:
 * ```
 * -- Each of ready and color changes only when given. No row back means they're not in the room.
 * UPDATE room_players
 * SET ready = coalesce(:ready, ready), color = coalesce(:color, color)
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * RETURNING player_id
 * ```
 */
export const updateRoomPlayer = new PreparedQuery<IUpdateRoomPlayerParams,IUpdateRoomPlayerResult>(updateRoomPlayerIR);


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


/** 'SetLineupName' parameters type */
export interface ISetLineupNameParams {
  lineup_name?: string | null | void;
  player_id: string;
  room_id: string;
}

/** 'SetLineupName' return type */
export interface ISetLineupNameResult {
  lineup_name: string | null;
}

/** 'SetLineupName' query type */
export interface ISetLineupNameQuery {
  params: ISetLineupNameParams;
  result: ISetLineupNameResult;
}

const setLineupNameIR: any = {"usedParamSet":{"lineup_name":true,"room_id":true,"player_id":true},"params":[{"name":"lineup_name","required":false,"transform":{"type":"scalar"},"locs":[{"a":100,"b":111}]},{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":129,"b":137}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":155,"b":165}]}],"statement":"-- Null clears it. No row back means they're not in the room.\nUPDATE room_players\nSET lineup_name = :lineup_name\nWHERE room_id = :room_id! AND player_id = :player_id!\nRETURNING lineup_name"};

/**
 * Query generated from SQL:
 * ```
 * -- Null clears it. No row back means they're not in the room.
 * UPDATE room_players
 * SET lineup_name = :lineup_name
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * RETURNING lineup_name
 * ```
 */
export const setLineupName = new PreparedQuery<ISetLineupNameParams,ISetLineupNameResult>(setLineupNameIR);


