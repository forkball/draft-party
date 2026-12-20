/** Types generated for queries found in "src/db/queries/players.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type DateOrString = Date | string;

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
  now: DateOrString;
  player_id: string;
  room_id: string;
}

/** 'SetLineupName' return type */
export interface ISetLineupNameResult {
  lineup_name: string | null;
  waiting: number;
}

/** 'SetLineupName' query type */
export interface ISetLineupNameQuery {
  params: ISetLineupNameParams;
  result: ISetLineupNameResult;
}

const setLineupNameIR: any = {"usedParamSet":{"lineup_name":true,"now":true,"room_id":true,"player_id":true},"params":[{"name":"lineup_name","required":false,"transform":{"type":"scalar"},"locs":[{"a":241,"b":252}]},{"name":"now","required":true,"transform":{"type":"scalar"},"locs":[{"a":285,"b":289}]},{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":310,"b":318},{"a":473,"b":481}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":336,"b":346}]}],"statement":"-- Null skips naming, or clears a name. Either way the player is done naming. No row back\n-- means they're not in the room. `waiting` counts the players who haven't named theirs yet.\nWITH named AS (\n  UPDATE room_players\n  SET lineup_name = :lineup_name, named_at = coalesce(named_at, :now!)\n  WHERE room_id = :room_id! AND player_id = :player_id!\n  RETURNING player_id, lineup_name\n)\nSELECT named.lineup_name,\n  (SELECT count(*) FROM room_players rp\n   WHERE rp.room_id = :room_id! AND rp.named_at IS NULL AND rp.player_id <> named.player_id)\n    AS \"waiting!\"\nFROM named"};

/**
 * Query generated from SQL:
 * ```
 * -- Null skips naming, or clears a name. Either way the player is done naming. No row back
 * -- means they're not in the room. `waiting` counts the players who haven't named theirs yet.
 * WITH named AS (
 *   UPDATE room_players
 *   SET lineup_name = :lineup_name, named_at = coalesce(named_at, :now!)
 *   WHERE room_id = :room_id! AND player_id = :player_id!
 *   RETURNING player_id, lineup_name
 * )
 * SELECT named.lineup_name,
 *   (SELECT count(*) FROM room_players rp
 *    WHERE rp.room_id = :room_id! AND rp.named_at IS NULL AND rp.player_id <> named.player_id)
 *     AS "waiting!"
 * FROM named
 * ```
 */
export const setLineupName = new PreparedQuery<ISetLineupNameParams,ISetLineupNameResult>(setLineupNameIR);


/** 'OpenVoting' parameters type */
export interface IOpenVotingParams {
  id: string;
  voting_closes_at: DateOrString;
  voting_opens_at: DateOrString;
}

/** 'OpenVoting' return type */
export type IOpenVotingResult = void;

/** 'OpenVoting' query type */
export interface IOpenVotingQuery {
  params: IOpenVotingParams;
  result: IOpenVotingResult;
}

const openVotingIR: any = {"usedParamSet":{"voting_opens_at":true,"voting_closes_at":true,"id":true},"params":[{"name":"voting_opens_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":84,"b":100}]},{"name":"voting_closes_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":122,"b":139}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":152,"b":155}]}],"statement":"-- Ends naming now: the window counts from here.\nUPDATE rooms\nSET voting_opens_at = :voting_opens_at!, voting_closes_at = :voting_closes_at!\nWHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * -- Ends naming now: the window counts from here.
 * UPDATE rooms
 * SET voting_opens_at = :voting_opens_at!, voting_closes_at = :voting_closes_at!
 * WHERE id = :id!
 * ```
 */
export const openVoting = new PreparedQuery<IOpenVotingParams,IOpenVotingResult>(openVotingIR);


