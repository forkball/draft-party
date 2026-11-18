/** Types generated for queries found in "src/db/queries/drafts.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type DateOrString = Date | string;

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** 'InsertRoomArtists' parameters type */
export interface IInsertRoomArtistsParams {
  artists: readonly ({
    room_id: string,
    artist_id: string,
    name: string,
    popularity: number,
    tier: number
  })[];
}

/** 'InsertRoomArtists' return type */
export type IInsertRoomArtistsResult = void;

/** 'InsertRoomArtists' query type */
export interface IInsertRoomArtistsQuery {
  params: IInsertRoomArtistsParams;
  result: IInsertRoomArtistsResult;
}

const insertRoomArtistsIR: any = {"usedParamSet":{"artists":true},"params":[{"name":"artists","required":false,"transform":{"type":"pick_array_spread","keys":[{"name":"room_id","required":true},{"name":"artist_id","required":true},{"name":"name","required":true},{"name":"popularity","required":true},{"name":"tier","required":true}]},"locs":[{"a":77,"b":84}]}],"statement":"INSERT INTO room_artists (room_id, artist_id, name, popularity, tier)\nVALUES :artists"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_artists (room_id, artist_id, name, popularity, tier)
 * VALUES :artists
 * ```
 */
export const insertRoomArtists = new PreparedQuery<IInsertRoomArtistsParams,IInsertRoomArtistsResult>(insertRoomArtistsIR);


/** 'SetDraftPosition' parameters type */
export interface ISetDraftPositionParams {
  draft_position: number;
  player_id: string;
  room_id: string;
}

/** 'SetDraftPosition' return type */
export type ISetDraftPositionResult = void;

/** 'SetDraftPosition' query type */
export interface ISetDraftPositionQuery {
  params: ISetDraftPositionParams;
  result: ISetDraftPositionResult;
}

const setDraftPositionIR: any = {"usedParamSet":{"draft_position":true,"room_id":true,"player_id":true},"params":[{"name":"draft_position","required":true,"transform":{"type":"scalar"},"locs":[{"a":86,"b":101}]},{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":119,"b":127}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":145,"b":155}]}],"statement":"-- 1 is the first player in the draft order.\nUPDATE room_players\nSET draft_position = :draft_position!\nWHERE room_id = :room_id! AND player_id = :player_id!"};

/**
 * Query generated from SQL:
 * ```
 * -- 1 is the first player in the draft order.
 * UPDATE room_players
 * SET draft_position = :draft_position!
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * ```
 */
export const setDraftPosition = new PreparedQuery<ISetDraftPositionParams,ISetDraftPositionResult>(setDraftPositionIR);


/** 'MarkRoomDrafting' parameters type */
export interface IMarkRoomDraftingParams {
  id: string;
  started_at: DateOrString;
}

/** 'MarkRoomDrafting' return type */
export type IMarkRoomDraftingResult = void;

/** 'MarkRoomDrafting' query type */
export interface IMarkRoomDraftingQuery {
  params: IMarkRoomDraftingParams;
  result: IMarkRoomDraftingResult;
}

const markRoomDraftingIR: any = {"usedParamSet":{"started_at":true,"id":true},"params":[{"name":"started_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":51,"b":62}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":75,"b":78}]}],"statement":"UPDATE rooms\nSET status = 'drafting', started_at = :started_at!\nWHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE rooms
 * SET status = 'drafting', started_at = :started_at!
 * WHERE id = :id!
 * ```
 */
export const markRoomDrafting = new PreparedQuery<IMarkRoomDraftingParams,IMarkRoomDraftingResult>(markRoomDraftingIR);


/** 'InsertRoomState' parameters type */
export interface IInsertRoomStateParams {
  room_id: string;
  state: Json;
  version: number;
}

/** 'InsertRoomState' return type */
export type IInsertRoomStateResult = void;

/** 'InsertRoomState' query type */
export interface IInsertRoomStateQuery {
  params: IInsertRoomStateParams;
  result: IInsertRoomStateResult;
}

const insertRoomStateIR: any = {"usedParamSet":{"room_id":true,"version":true,"state":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":57,"b":65}]},{"name":"version","required":true,"transform":{"type":"scalar"},"locs":[{"a":68,"b":76}]},{"name":"state","required":true,"transform":{"type":"scalar"},"locs":[{"a":79,"b":85}]}],"statement":"INSERT INTO room_state (room_id, version, state)\nVALUES (:room_id!, :version!, :state!)"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_state (room_id, version, state)
 * VALUES (:room_id!, :version!, :state!)
 * ```
 */
export const insertRoomState = new PreparedQuery<IInsertRoomStateParams,IInsertRoomStateResult>(insertRoomStateIR);


/** 'InsertRoomEvent' parameters type */
export interface IInsertRoomEventParams {
  payload: Json;
  room_id: string;
  type: string;
  version: number;
}

/** 'InsertRoomEvent' return type */
export type IInsertRoomEventResult = void;

/** 'InsertRoomEvent' query type */
export interface IInsertRoomEventQuery {
  params: IInsertRoomEventParams;
  result: IInsertRoomEventResult;
}

const insertRoomEventIR: any = {"usedParamSet":{"room_id":true,"version":true,"type":true,"payload":true},"params":[{"name":"room_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":66,"b":74}]},{"name":"version","required":true,"transform":{"type":"scalar"},"locs":[{"a":77,"b":85}]},{"name":"type","required":true,"transform":{"type":"scalar"},"locs":[{"a":88,"b":93}]},{"name":"payload","required":true,"transform":{"type":"scalar"},"locs":[{"a":96,"b":104}]}],"statement":"INSERT INTO room_events (room_id, version, type, payload)\nVALUES (:room_id!, :version!, :type!, :payload!)"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_events (room_id, version, type, payload)
 * VALUES (:room_id!, :version!, :type!, :payload!)
 * ```
 */
export const insertRoomEvent = new PreparedQuery<IInsertRoomEventParams,IInsertRoomEventResult>(insertRoomEventIR);


