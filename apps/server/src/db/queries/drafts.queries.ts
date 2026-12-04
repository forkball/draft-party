/** Types generated for queries found in "src/db/queries/drafts.sql" */
import { PreparedQuery } from "@pgtyped/runtime";

export type DateOrString = Date | string;

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

/** 'InsertRoomArtists' parameters type */
export interface IInsertRoomArtistsParams {
  artists: readonly {
    room_id: string;
    artist_id: string;
    name: string;
    popularity: number;
    tier: number;
  }[];
}

/** 'InsertRoomArtists' return type */
export type IInsertRoomArtistsResult = void;

/** 'InsertRoomArtists' query type */
export interface IInsertRoomArtistsQuery {
  params: IInsertRoomArtistsParams;
  result: IInsertRoomArtistsResult;
}

const insertRoomArtistsIR: any = {
  usedParamSet: { artists: true },
  params: [
    {
      name: "artists",
      required: false,
      transform: {
        type: "pick_array_spread",
        keys: [
          { name: "room_id", required: true },
          { name: "artist_id", required: true },
          { name: "name", required: true },
          { name: "popularity", required: true },
          { name: "tier", required: true },
        ],
      },
      locs: [{ a: 77, b: 84 }],
    },
  ],
  statement:
    "INSERT INTO room_artists (room_id, artist_id, name, popularity, tier)\nVALUES :artists",
};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_artists (room_id, artist_id, name, popularity, tier)
 * VALUES :artists
 * ```
 */
export const insertRoomArtists = new PreparedQuery<
  IInsertRoomArtistsParams,
  IInsertRoomArtistsResult
>(insertRoomArtistsIR);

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

const setDraftPositionIR: any = {
  usedParamSet: { draft_position: true, room_id: true, player_id: true },
  params: [
    {
      name: "draft_position",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 86, b: 101 }],
    },
    { name: "room_id", required: true, transform: { type: "scalar" }, locs: [{ a: 119, b: 127 }] },
    {
      name: "player_id",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 145, b: 155 }],
    },
  ],
  statement:
    "-- 1 is the first player in the draft order.\nUPDATE room_players\nSET draft_position = :draft_position!\nWHERE room_id = :room_id! AND player_id = :player_id!",
};

/**
 * Query generated from SQL:
 * ```
 * -- 1 is the first player in the draft order.
 * UPDATE room_players
 * SET draft_position = :draft_position!
 * WHERE room_id = :room_id! AND player_id = :player_id!
 * ```
 */
export const setDraftPosition = new PreparedQuery<ISetDraftPositionParams, ISetDraftPositionResult>(
  setDraftPositionIR,
);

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

const markRoomDraftingIR: any = {
  usedParamSet: { started_at: true, id: true },
  params: [
    { name: "started_at", required: true, transform: { type: "scalar" }, locs: [{ a: 51, b: 62 }] },
    { name: "id", required: true, transform: { type: "scalar" }, locs: [{ a: 75, b: 78 }] },
  ],
  statement: "UPDATE rooms\nSET status = 'drafting', started_at = :started_at!\nWHERE id = :id!",
};

/**
 * Query generated from SQL:
 * ```
 * UPDATE rooms
 * SET status = 'drafting', started_at = :started_at!
 * WHERE id = :id!
 * ```
 */
export const markRoomDrafting = new PreparedQuery<IMarkRoomDraftingParams, IMarkRoomDraftingResult>(
  markRoomDraftingIR,
);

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

const insertRoomStateIR: any = {
  usedParamSet: { room_id: true, version: true, state: true },
  params: [
    { name: "room_id", required: true, transform: { type: "scalar" }, locs: [{ a: 57, b: 65 }] },
    { name: "version", required: true, transform: { type: "scalar" }, locs: [{ a: 68, b: 76 }] },
    { name: "state", required: true, transform: { type: "scalar" }, locs: [{ a: 79, b: 85 }] },
  ],
  statement:
    "INSERT INTO room_state (room_id, version, state)\nVALUES (:room_id!, :version!, :state!)",
};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_state (room_id, version, state)
 * VALUES (:room_id!, :version!, :state!)
 * ```
 */
export const insertRoomState = new PreparedQuery<IInsertRoomStateParams, IInsertRoomStateResult>(
  insertRoomStateIR,
);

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

const insertRoomEventIR: any = {
  usedParamSet: { room_id: true, version: true, type: true, payload: true },
  params: [
    { name: "room_id", required: true, transform: { type: "scalar" }, locs: [{ a: 66, b: 74 }] },
    { name: "version", required: true, transform: { type: "scalar" }, locs: [{ a: 77, b: 85 }] },
    { name: "type", required: true, transform: { type: "scalar" }, locs: [{ a: 88, b: 93 }] },
    { name: "payload", required: true, transform: { type: "scalar" }, locs: [{ a: 96, b: 104 }] },
  ],
  statement:
    "INSERT INTO room_events (room_id, version, type, payload)\nVALUES (:room_id!, :version!, :type!, :payload!)",
};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO room_events (room_id, version, type, payload)
 * VALUES (:room_id!, :version!, :type!, :payload!)
 * ```
 */
export const insertRoomEvent = new PreparedQuery<IInsertRoomEventParams, IInsertRoomEventResult>(
  insertRoomEventIR,
);

/** 'UpdateRoomState' parameters type */
export interface IUpdateRoomStateParams {
  expected_version: number;
  room_id: string;
  state: Json;
  version: number;
}

/** 'UpdateRoomState' return type */
export interface IUpdateRoomStateResult {
  version: number;
}

/** 'UpdateRoomState' query type */
export interface IUpdateRoomStateQuery {
  params: IUpdateRoomStateParams;
  result: IUpdateRoomStateResult;
}

const updateRoomStateIR: any = {
  usedParamSet: { version: true, state: true, room_id: true, expected_version: true },
  params: [
    { name: "version", required: true, transform: { type: "scalar" }, locs: [{ a: 184, b: 192 }] },
    { name: "state", required: true, transform: { type: "scalar" }, locs: [{ a: 203, b: 209 }] },
    { name: "room_id", required: true, transform: { type: "scalar" }, locs: [{ a: 247, b: 255 }] },
    {
      name: "expected_version",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 271, b: 288 }],
    },
  ],
  statement:
    "-- Only matches while the saved version is the one the change was made from, so a\n-- stale writer updates nothing instead of overwriting a newer state.\nUPDATE room_state\nSET version = :version!, state = :state!, updated_at = now()\nWHERE room_id = :room_id! AND version = :expected_version!\nRETURNING version",
};

/**
 * Query generated from SQL:
 * ```
 * -- Only matches while the saved version is the one the change was made from, so a
 * -- stale writer updates nothing instead of overwriting a newer state.
 * UPDATE room_state
 * SET version = :version!, state = :state!, updated_at = now()
 * WHERE room_id = :room_id! AND version = :expected_version!
 * RETURNING version
 * ```
 */
export const updateRoomState = new PreparedQuery<IUpdateRoomStateParams, IUpdateRoomStateResult>(
  updateRoomStateIR,
);

/** 'InsertLineupPicks' parameters type */
export interface IInsertLineupPicksParams {
  picks: readonly {
    room_id: string;
    player_id: string;
    artist_id: string;
    tier: number;
    price: number;
    lot_number: number;
  }[];
}

/** 'InsertLineupPicks' return type */
export type IInsertLineupPicksResult = void;

/** 'InsertLineupPicks' query type */
export interface IInsertLineupPicksQuery {
  params: IInsertLineupPicksParams;
  result: IInsertLineupPicksResult;
}

const insertLineupPicksIR: any = {
  usedParamSet: { picks: true },
  params: [
    {
      name: "picks",
      required: false,
      transform: {
        type: "pick_array_spread",
        keys: [
          { name: "room_id", required: true },
          { name: "player_id", required: true },
          { name: "artist_id", required: true },
          { name: "tier", required: true },
          { name: "price", required: true },
          { name: "lot_number", required: true },
        ],
      },
      locs: [{ a: 89, b: 94 }],
    },
  ],
  statement:
    "INSERT INTO lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)\nVALUES :picks",
};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO lineup_picks (room_id, player_id, artist_id, tier, price, lot_number)
 * VALUES :picks
 * ```
 */
export const insertLineupPicks = new PreparedQuery<
  IInsertLineupPicksParams,
  IInsertLineupPicksResult
>(insertLineupPicksIR);

/** 'MarkRoomVoting' parameters type */
export interface IMarkRoomVotingParams {
  default_window_hours: number;
  draft_completed_at: DateOrString;
  id: string;
}

/** 'MarkRoomVoting' return type */
export type IMarkRoomVotingResult = void;

/** 'MarkRoomVoting' query type */
export interface IMarkRoomVotingQuery {
  params: IMarkRoomVotingParams;
  result: IMarkRoomVotingResult;
}

const markRoomVotingIR: any = {
  usedParamSet: { draft_completed_at: true, default_window_hours: true, id: true },
  params: [
    {
      name: "draft_completed_at",
      required: true,
      transform: { type: "scalar" },
      locs: [
        { a: 194, b: 213 },
        { a: 242, b: 261 },
      ],
    },
    {
      name: "default_window_hours",
      required: true,
      transform: { type: "scalar" },
      locs: [{ a: 363, b: 384 }],
    },
    { name: "id", required: true, transform: { type: "scalar" }, locs: [{ a: 407, b: 410 }] },
  ],
  statement:
    "-- Voting opens for the window in the room's settings. Rooms saved before it was a\n-- setting don't store it, so they get the default.\nUPDATE rooms\nSET status = 'voting',\n  draft_completed_at = :draft_completed_at!,\n  voting_closes_at = CAST(:draft_completed_at! AS timestamptz)\n    + make_interval(hours => coalesce((settings ->> 'votingWindowHours')::int, CAST(:default_window_hours! AS int)))\nWHERE id = :id!",
};

/**
 * Query generated from SQL:
 * ```
 * -- Voting opens for the window in the room's settings. Rooms saved before it was a
 * -- setting don't store it, so they get the default.
 * UPDATE rooms
 * SET status = 'voting',
 *   draft_completed_at = :draft_completed_at!,
 *   voting_closes_at = CAST(:draft_completed_at! AS timestamptz)
 *     + make_interval(hours => coalesce((settings ->> 'votingWindowHours')::int, CAST(:default_window_hours! AS int)))
 * WHERE id = :id!
 * ```
 */
export const markRoomVoting = new PreparedQuery<IMarkRoomVotingParams, IMarkRoomVotingResult>(
  markRoomVotingIR,
);

/** 'SelectRunningDrafts' parameters type */
export type ISelectRunningDraftsParams = void;

/** 'SelectRunningDrafts' return type */
export interface ISelectRunningDraftsResult {
  code: string;
  room_id: string;
  state: Json;
  version: number;
}

/** 'SelectRunningDrafts' query type */
export interface ISelectRunningDraftsQuery {
  params: ISelectRunningDraftsParams;
  result: ISelectRunningDraftsResult;
}

const selectRunningDraftsIR: any = {
  usedParamSet: {},
  params: [],
  statement:
    "-- Every draft in progress, to pick back up when the server starts.\nSELECT rooms.id AS room_id, rooms.code, room_state.version, room_state.state\nFROM rooms\nJOIN room_state ON room_state.room_id = rooms.id\nWHERE rooms.status = 'drafting'\nORDER BY rooms.started_at",
};

/**
 * Query generated from SQL:
 * ```
 * -- Every draft in progress, to pick back up when the server starts.
 * SELECT rooms.id AS room_id, rooms.code, room_state.version, room_state.state
 * FROM rooms
 * JOIN room_state ON room_state.room_id = rooms.id
 * WHERE rooms.status = 'drafting'
 * ORDER BY rooms.started_at
 * ```
 */
export const selectRunningDrafts = new PreparedQuery<
  ISelectRunningDraftsParams,
  ISelectRunningDraftsResult
>(selectRunningDraftsIR);
