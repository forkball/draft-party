/** Types generated for queries found in "src/db/queries/rooms.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** 'FindRoomByCode' parameters type */
export interface IFindRoomByCodeParams {
  code: string;
}

/** 'FindRoomByCode' return type */
export interface IFindRoomByCodeResult {
  code: string;
  created_at: Date;
  draft_completed_at: Date | null;
  id: string;
  owner_guest_id: string;
  settings: Json;
  started_at: Date | null;
  status: string;
}

/** 'FindRoomByCode' query type */
export interface IFindRoomByCodeQuery {
  params: IFindRoomByCodeParams;
  result: IFindRoomByCodeResult;
}

const findRoomByCodeIR: any = {"usedParamSet":{"code":true},"params":[{"name":"code","required":true,"transform":{"type":"scalar"},"locs":[{"a":118,"b":123}]}],"statement":"SELECT id, code, owner_guest_id, status, settings, created_at, started_at, draft_completed_at\nFROM rooms\nWHERE code = :code!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT id, code, owner_guest_id, status, settings, created_at, started_at, draft_completed_at
 * FROM rooms
 * WHERE code = :code!
 * ```
 */
export const findRoomByCode = new PreparedQuery<IFindRoomByCodeParams,IFindRoomByCodeResult>(findRoomByCodeIR);


/** 'LockRoomByCode' parameters type */
export interface ILockRoomByCodeParams {
  code: string;
}

/** 'LockRoomByCode' return type */
export interface ILockRoomByCodeResult {
  code: string;
  created_at: Date;
  id: string;
  owner_guest_id: string;
  settings: Json;
  status: string;
}

/** 'LockRoomByCode' query type */
export interface ILockRoomByCodeQuery {
  params: ILockRoomByCodeParams;
  result: ILockRoomByCodeResult;
}

const lockRoomByCodeIR: any = {"usedParamSet":{"code":true},"params":[{"name":"code","required":true,"transform":{"type":"scalar"},"locs":[{"a":195,"b":200}]}],"statement":"-- Locks the room's row until the transaction ends, so joins and leaves for the same room run one at a time.\nSELECT id, code, owner_guest_id, status, settings, created_at\nFROM rooms\nWHERE code = :code!\nFOR UPDATE"};

/**
 * Query generated from SQL:
 * ```
 * -- Locks the room's row until the transaction ends, so joins and leaves for the same room run one at a time.
 * SELECT id, code, owner_guest_id, status, settings, created_at
 * FROM rooms
 * WHERE code = :code!
 * FOR UPDATE
 * ```
 */
export const lockRoomByCode = new PreparedQuery<ILockRoomByCodeParams,ILockRoomByCodeResult>(lockRoomByCodeIR);


/** 'InsertRoom' parameters type */
export interface IInsertRoomParams {
  code: string;
  owner_guest_id: string;
  settings: Json;
}

/** 'InsertRoom' return type */
export interface IInsertRoomResult {
  code: string;
  created_at: Date;
  id: string;
  owner_guest_id: string;
  settings: Json;
  status: string;
}

/** 'InsertRoom' query type */
export interface IInsertRoomQuery {
  params: IInsertRoomParams;
  result: IInsertRoomResult;
}

const insertRoomIR: any = {"usedParamSet":{"code":true,"owner_guest_id":true,"settings":true},"params":[{"name":"code","required":true,"transform":{"type":"scalar"},"locs":[{"a":59,"b":64}]},{"name":"owner_guest_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":67,"b":82}]},{"name":"settings","required":true,"transform":{"type":"scalar"},"locs":[{"a":85,"b":94}]}],"statement":"INSERT INTO rooms (code, owner_guest_id, settings)\nVALUES (:code!, :owner_guest_id!, :settings!)\nRETURNING id, code, owner_guest_id, status, settings, created_at"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO rooms (code, owner_guest_id, settings)
 * VALUES (:code!, :owner_guest_id!, :settings!)
 * RETURNING id, code, owner_guest_id, status, settings, created_at
 * ```
 */
export const insertRoom = new PreparedQuery<IInsertRoomParams,IInsertRoomResult>(insertRoomIR);


/** 'UpdateRoomSettings' parameters type */
export interface IUpdateRoomSettingsParams {
  id: string;
  settings: Json;
}

/** 'UpdateRoomSettings' return type */
export type IUpdateRoomSettingsResult = void;

/** 'UpdateRoomSettings' query type */
export interface IUpdateRoomSettingsQuery {
  params: IUpdateRoomSettingsParams;
  result: IUpdateRoomSettingsResult;
}

const updateRoomSettingsIR: any = {"usedParamSet":{"settings":true,"id":true},"params":[{"name":"settings","required":true,"transform":{"type":"scalar"},"locs":[{"a":28,"b":37}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":50,"b":53}]}],"statement":"UPDATE rooms\nSET settings = :settings!\nWHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE rooms
 * SET settings = :settings!
 * WHERE id = :id!
 * ```
 */
export const updateRoomSettings = new PreparedQuery<IUpdateRoomSettingsParams,IUpdateRoomSettingsResult>(updateRoomSettingsIR);


/** 'ListRoomsForGuest' parameters type */
export interface IListRoomsForGuestParams {
  guest_id: string;
  limit: number;
}

/** 'ListRoomsForGuest' return type */
export interface IListRoomsForGuestResult {
  code: string;
  owner_guest_id: string;
  player_count: number;
  status: string;
}

/** 'ListRoomsForGuest' query type */
export interface IListRoomsForGuestQuery {
  params: IListRoomsForGuestParams;
  result: IListRoomsForGuestResult;
}

const listRoomsForGuestIR: any = {"usedParamSet":{"guest_id":true,"limit":true},"params":[{"name":"guest_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":256,"b":265}]},{"name":"limit","required":true,"transform":{"type":"scalar"},"locs":[{"a":306,"b":312}]}],"statement":"-- The rooms a guest is in, most recently joined first.\nSELECT r.code, r.status, r.owner_guest_id,\n  (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS \"player_count!\"\nFROM room_players me\nJOIN rooms r ON r.id = me.room_id\nWHERE me.guest_id = :guest_id!\nORDER BY me.joined_at DESC, r.id\nLIMIT :limit!"};

/**
 * Query generated from SQL:
 * ```
 * -- The rooms a guest is in, most recently joined first.
 * SELECT r.code, r.status, r.owner_guest_id,
 *   (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS "player_count!"
 * FROM room_players me
 * JOIN rooms r ON r.id = me.room_id
 * WHERE me.guest_id = :guest_id!
 * ORDER BY me.joined_at DESC, r.id
 * LIMIT :limit!
 * ```
 */
export const listRoomsForGuest = new PreparedQuery<IListRoomsForGuestParams,IListRoomsForGuestResult>(listRoomsForGuestIR);


/** 'ListOpenLobbies' parameters type */
export interface IListOpenLobbiesParams {
  limit: number;
  max_players: number;
}

/** 'ListOpenLobbies' return type */
export interface IListOpenLobbiesResult {
  code: string;
  player_count: number;
  status: string;
}

/** 'ListOpenLobbies' query type */
export interface IListOpenLobbiesQuery {
  params: IListOpenLobbiesParams;
  result: IListOpenLobbiesResult;
}

const listOpenLobbiesIR: any = {"usedParamSet":{"max_players":true,"limit":true},"params":[{"name":"max_players","required":true,"transform":{"type":"scalar"},"locs":[{"a":415,"b":427}]},{"name":"limit","required":true,"transform":{"type":"scalar"},"locs":[{"a":468,"b":474}]}],"statement":"-- Public rooms in the lobby with a free seat, newest first.\nSELECT r.code, r.status, counts.player_count AS \"player_count!\"\nFROM rooms r\nCROSS JOIN LATERAL (\n  SELECT count(*) AS player_count FROM room_players p WHERE p.room_id = r.id\n) counts\n-- These two conditions match the rooms_open_lobbies_idx partial index.\nWHERE r.status = 'lobby'\n  AND r.settings ->> 'visibility' = 'public'\n  AND counts.player_count < :max_players!\nORDER BY r.created_at DESC, r.id\nLIMIT :limit!"};

/**
 * Query generated from SQL:
 * ```
 * -- Public rooms in the lobby with a free seat, newest first.
 * SELECT r.code, r.status, counts.player_count AS "player_count!"
 * FROM rooms r
 * CROSS JOIN LATERAL (
 *   SELECT count(*) AS player_count FROM room_players p WHERE p.room_id = r.id
 * ) counts
 * -- These two conditions match the rooms_open_lobbies_idx partial index.
 * WHERE r.status = 'lobby'
 *   AND r.settings ->> 'visibility' = 'public'
 *   AND counts.player_count < :max_players!
 * ORDER BY r.created_at DESC, r.id
 * LIMIT :limit!
 * ```
 */
export const listOpenLobbies = new PreparedQuery<IListOpenLobbiesParams,IListOpenLobbiesResult>(listOpenLobbiesIR);


