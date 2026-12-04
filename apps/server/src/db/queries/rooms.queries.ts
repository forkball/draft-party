/** Types generated for queries found in "src/db/queries/rooms.sql" */
import { PreparedQuery } from "@pgtyped/runtime";

export type DateOrString = Date | string;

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
  owner_player_id: string;
  settings: Json;
  started_at: Date | null;
  status: string;
  voting_closed_at: Date | null;
  voting_closes_at: Date | null;
  voting_ended_at: Date | null;
}

/** 'FindRoomByCode' query type */
export interface IFindRoomByCodeQuery {
  params: IFindRoomByCodeParams;
  result: IFindRoomByCodeResult;
}

const findRoomByCodeIR: any = {
  usedParamSet: { code: true },
  params: [
    { name: "code", required: true, transform: { type: "scalar" }, locs: [{ a: 200, b: 205 }] },
  ],
  statement:
    "SELECT id, code, owner_player_id, status, settings, created_at, started_at, draft_completed_at,\n  voting_closes_at, voting_closed_at, voting_ended_at(rooms) AS voting_ended_at\nFROM rooms\nWHERE code = :code!",
};

/**
 * Query generated from SQL:
 * ```
 * SELECT id, code, owner_player_id, status, settings, created_at, started_at, draft_completed_at,
 *   voting_closes_at, voting_closed_at, voting_ended_at(rooms) AS voting_ended_at
 * FROM rooms
 * WHERE code = :code!
 * ```
 */
export const findRoomByCode = new PreparedQuery<IFindRoomByCodeParams, IFindRoomByCodeResult>(
  findRoomByCodeIR,
);

/** 'LockRoomByCode' parameters type */
export interface ILockRoomByCodeParams {
  code: string;
}

/** 'LockRoomByCode' return type */
export interface ILockRoomByCodeResult {
  code: string;
  created_at: Date;
  draft_completed_at: Date | null;
  id: string;
  owner_player_id: string;
  settings: Json;
  status: string;
  voting_closed_at: Date | null;
  voting_closes_at: Date | null;
  voting_ended_at: Date | null;
}

/** 'LockRoomByCode' query type */
export interface ILockRoomByCodeQuery {
  params: ILockRoomByCodeParams;
  result: ILockRoomByCodeResult;
}

const lockRoomByCodeIR: any = {
  usedParamSet: { code: true },
  params: [
    { name: "code", required: true, transform: { type: "scalar" }, locs: [{ a: 297, b: 302 }] },
  ],
  statement:
    "-- Locks the room's row until the transaction ends, so joins and leaves for the same room run one at a time.\nSELECT id, code, owner_player_id, status, settings, created_at, draft_completed_at,\n  voting_closes_at, voting_closed_at, voting_ended_at(rooms) AS voting_ended_at\nFROM rooms\nWHERE code = :code!\nFOR UPDATE",
};

/**
 * Query generated from SQL:
 * ```
 * -- Locks the room's row until the transaction ends, so joins and leaves for the same room run one at a time.
 * SELECT id, code, owner_player_id, status, settings, created_at, draft_completed_at,
 *   voting_closes_at, voting_closed_at, voting_ended_at(rooms) AS voting_ended_at
 * FROM rooms
 * WHERE code = :code!
 * FOR UPDATE
 * ```
 */
export const lockRoomByCode = new PreparedQuery<ILockRoomByCodeParams, ILockRoomByCodeResult>(
  lockRoomByCodeIR,
);

/** 'LockOwner' parameters type */
export interface ILockOwnerParams {
  player_id: string;
}

/** 'LockOwner' return type */
export interface ILockOwnerResult {
  pg_advisory_xact_lock: undefined | null;
}

/** 'LockOwner' query type */
export interface ILockOwnerQuery {
  params: ILockOwnerParams;
  result: ILockOwnerResult;
}

const lockOwnerIR: any = {
  usedParamSet: { player_id: true },
  params: [
    {
      name: "player_id",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 144, b: 154 }],
    },
  ],
  statement:
    "-- Until the transaction ends, so one player's room creations run one at a time.\nSELECT pg_advisory_xact_lock(hashtextextended('room-owner:' || :player_id!, 0))",
};

/**
 * Query generated from SQL:
 * ```
 * -- Until the transaction ends, so one player's room creations run one at a time.
 * SELECT pg_advisory_xact_lock(hashtextextended('room-owner:' || :player_id!, 0))
 * ```
 */
export const lockOwner = new PreparedQuery<ILockOwnerParams, ILockOwnerResult>(lockOwnerIR);

/** 'FindOpenRoomOf' parameters type */
export interface IFindOpenRoomOfParams {
  player_id: string;
}

/** 'FindOpenRoomOf' return type */
export interface IFindOpenRoomOfResult {
  code: string;
}

/** 'FindOpenRoomOf' query type */
export interface IFindOpenRoomOfQuery {
  params: IFindOpenRoomOfParams;
  result: IFindOpenRoomOfResult;
}

const findOpenRoomOfIR: any = {
  usedParamSet: { player_id: true },
  params: [
    {
      name: "player_id",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 173, b: 183 }],
    },
  ],
  statement:
    "-- A room the player is in, as owner or guest, that's still in the lobby or drafting.\nSELECT r.code\nFROM room_players p\nJOIN rooms r ON r.id = p.room_id\nWHERE p.player_id = :player_id! AND r.status IN ('lobby', 'drafting')\nLIMIT 1",
};

/**
 * Query generated from SQL:
 * ```
 * -- A room the player is in, as owner or guest, that's still in the lobby or drafting.
 * SELECT r.code
 * FROM room_players p
 * JOIN rooms r ON r.id = p.room_id
 * WHERE p.player_id = :player_id! AND r.status IN ('lobby', 'drafting')
 * LIMIT 1
 * ```
 */
export const findOpenRoomOf = new PreparedQuery<IFindOpenRoomOfParams, IFindOpenRoomOfResult>(
  findOpenRoomOfIR,
);

/** 'InsertRoom' parameters type */
export interface IInsertRoomParams {
  code: string;
  owner_player_id: string;
  settings: Json;
}

/** 'InsertRoom' return type */
export interface IInsertRoomResult {
  code: string;
  created_at: Date;
  id: string;
  owner_player_id: string;
  settings: Json;
  status: string;
}

/** 'InsertRoom' query type */
export interface IInsertRoomQuery {
  params: IInsertRoomParams;
  result: IInsertRoomResult;
}

const insertRoomIR: any = {
  usedParamSet: { code: true, owner_player_id: true, settings: true },
  params: [
    { name: "code", required: true, transform: { type: "scalar" }, locs: [{ a: 60, b: 65 }] },
    {
      name: "owner_player_id",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 68, b: 84 }],
    },
    { name: "settings", required: true, transform: { type: "scalar" }, locs: [{ a: 87, b: 96 }] },
  ],
  statement:
    "INSERT INTO rooms (code, owner_player_id, settings)\nVALUES (:code!, :owner_player_id!, :settings!)\nRETURNING id, code, owner_player_id, status, settings, created_at",
};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO rooms (code, owner_player_id, settings)
 * VALUES (:code!, :owner_player_id!, :settings!)
 * RETURNING id, code, owner_player_id, status, settings, created_at
 * ```
 */
export const insertRoom = new PreparedQuery<IInsertRoomParams, IInsertRoomResult>(insertRoomIR);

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

const updateRoomSettingsIR: any = {
  usedParamSet: { settings: true, id: true },
  params: [
    { name: "settings", required: true, transform: { type: "scalar" }, locs: [{ a: 28, b: 37 }] },
    { name: "id", required: true, transform: { type: "scalar" }, locs: [{ a: 50, b: 53 }] },
  ],
  statement: "UPDATE rooms\nSET settings = :settings!\nWHERE id = :id!",
};

/**
 * Query generated from SQL:
 * ```
 * UPDATE rooms
 * SET settings = :settings!
 * WHERE id = :id!
 * ```
 */
export const updateRoomSettings = new PreparedQuery<
  IUpdateRoomSettingsParams,
  IUpdateRoomSettingsResult
>(updateRoomSettingsIR);

/** 'ListRoomsForPlayer' parameters type */
export interface IListRoomsForPlayerParams {
  limit: number;
  now: DateOrString;
  player_id: string;
}

/** 'ListRoomsForPlayer' return type */
export interface IListRoomsForPlayerResult {
  code: string;
  owner_player_id: string;
  player_count: number;
  settings: Json;
  status: string;
}

/** 'ListRoomsForPlayer' query type */
export interface IListRoomsForPlayerQuery {
  params: IListRoomsForPlayerParams;
  result: IListRoomsForPlayerResult;
}

const listRoomsForPlayerIR: any = {
  usedParamSet: { player_id: true, now: true, limit: true },
  params: [
    {
      name: "player_id",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 422, b: 432 }],
    },
    { name: "now", required: true, transform: { type: "scalar" }, locs: [{ a: 492, b: 496 }] },
    { name: "limit", required: true, transform: { type: "scalar" }, locs: [{ a: 538, b: 544 }] },
  ],
  statement:
    '-- The active rooms a player is in, most recently joined first. A room whose\n-- vote has ended (see voting_ended_at) is left out, here rather than after the\n-- LIMIT so old rooms can\'t crowd out active ones.\nSELECT r.code, r.status, r.owner_player_id, r.settings,\n  (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS "player_count!"\nFROM room_players me\nJOIN rooms r ON r.id = me.room_id\nWHERE me.player_id = :player_id!\n  AND (voting_ended_at(r) IS NULL OR voting_ended_at(r) > :now!)\nORDER BY me.joined_at DESC, r.id\nLIMIT :limit!',
};

/**
 * Query generated from SQL:
 * ```
 * -- The active rooms a player is in, most recently joined first. A room whose
 * -- vote has ended (see voting_ended_at) is left out, here rather than after the
 * -- LIMIT so old rooms can't crowd out active ones.
 * SELECT r.code, r.status, r.owner_player_id, r.settings,
 *   (SELECT count(*) FROM room_players p WHERE p.room_id = r.id) AS "player_count!"
 * FROM room_players me
 * JOIN rooms r ON r.id = me.room_id
 * WHERE me.player_id = :player_id!
 *   AND (voting_ended_at(r) IS NULL OR voting_ended_at(r) > :now!)
 * ORDER BY me.joined_at DESC, r.id
 * LIMIT :limit!
 * ```
 */
export const listRoomsForPlayer = new PreparedQuery<
  IListRoomsForPlayerParams,
  IListRoomsForPlayerResult
>(listRoomsForPlayerIR);

/** 'ListOpenLobbies' parameters type */
export interface IListOpenLobbiesParams {
  default_max_players: number;
  limit: number;
}

/** 'ListOpenLobbies' return type */
export interface IListOpenLobbiesResult {
  code: string;
  player_count: number;
  settings: Json;
  status: string;
}

/** 'ListOpenLobbies' query type */
export interface IListOpenLobbiesQuery {
  params: IListOpenLobbiesParams;
  result: IListOpenLobbiesResult;
}

const listOpenLobbiesIR: any = {
  usedParamSet: { default_max_players: true, limit: true },
  params: [
    {
      name: "default_max_players",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 560, b: 580 }],
    },
    { name: "limit", required: true, transform: { type: "scalar" }, locs: [{ a: 622, b: 628 }] },
  ],
  statement:
    "-- Public rooms in the lobby with a free seat, newest first. Rooms saved before\n-- maxPlayers was a setting don't store it, so they get the default.\nSELECT r.code, r.status, r.settings, counts.player_count AS \"player_count!\"\nFROM rooms r\nCROSS JOIN LATERAL (\n  SELECT count(*) AS player_count FROM room_players p WHERE p.room_id = r.id\n) counts\n-- These two conditions match the rooms_open_lobbies_idx partial index.\nWHERE r.status = 'lobby'\n  AND r.settings ->> 'visibility' = 'public'\n  AND counts.player_count < coalesce((r.settings ->> 'maxPlayers')::int, :default_max_players!)\nORDER BY r.created_at DESC, r.id\nLIMIT :limit!",
};

/**
 * Query generated from SQL:
 * ```
 * -- Public rooms in the lobby with a free seat, newest first. Rooms saved before
 * -- maxPlayers was a setting don't store it, so they get the default.
 * SELECT r.code, r.status, r.settings, counts.player_count AS "player_count!"
 * FROM rooms r
 * CROSS JOIN LATERAL (
 *   SELECT count(*) AS player_count FROM room_players p WHERE p.room_id = r.id
 * ) counts
 * -- These two conditions match the rooms_open_lobbies_idx partial index.
 * WHERE r.status = 'lobby'
 *   AND r.settings ->> 'visibility' = 'public'
 *   AND counts.player_count < coalesce((r.settings ->> 'maxPlayers')::int, :default_max_players!)
 * ORDER BY r.created_at DESC, r.id
 * LIMIT :limit!
 * ```
 */
export const listOpenLobbies = new PreparedQuery<IListOpenLobbiesParams, IListOpenLobbiesResult>(
  listOpenLobbiesIR,
);

/** 'DeleteRoom' parameters type */
export interface IDeleteRoomParams {
  id: string;
}

/** 'DeleteRoom' return type */
export type IDeleteRoomResult = void;

/** 'DeleteRoom' query type */
export interface IDeleteRoomQuery {
  params: IDeleteRoomParams;
  result: IDeleteRoomResult;
}

const deleteRoomIR: any = {
  usedParamSet: { id: true },
  params: [
    { name: "id", required: true, transform: { type: "scalar" }, locs: [{ a: 113, b: 116 }] },
  ],
  statement:
    "-- Its players, and everything else about the room, go with it (on delete cascade).\nDELETE FROM rooms\nWHERE id = :id!",
};

/**
 * Query generated from SQL:
 * ```
 * -- Its players, and everything else about the room, go with it (on delete cascade).
 * DELETE FROM rooms
 * WHERE id = :id!
 * ```
 */
export const deleteRoom = new PreparedQuery<IDeleteRoomParams, IDeleteRoomResult>(deleteRoomIR);
