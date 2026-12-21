/** Types generated for queries found in "src/db/queries/accounts.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type DateOrString = Date | string;

export type stringArray = (string)[];

/** 'FindAccountByPlayerId' parameters type */
export interface IFindAccountByPlayerIdParams {
  player_id: string;
}

/** 'FindAccountByPlayerId' return type */
export interface IFindAccountByPlayerIdResult {
  color: string | null;
  display_name: string | null;
  email: string;
  is_admin: boolean;
  password_hash: string;
  player_id: string;
  username: string;
}

/** 'FindAccountByPlayerId' query type */
export interface IFindAccountByPlayerIdQuery {
  params: IFindAccountByPlayerIdParams;
  result: IFindAccountByPlayerIdResult;
}

const findAccountByPlayerIdIR: any = {"usedParamSet":{"player_id":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":112,"b":122}]}],"statement":"SELECT player_id, username, email, password_hash, display_name, color, is_admin\nFROM accounts\nWHERE player_id = :player_id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT player_id, username, email, password_hash, display_name, color, is_admin
 * FROM accounts
 * WHERE player_id = :player_id!
 * ```
 */
export const findAccountByPlayerId = new PreparedQuery<IFindAccountByPlayerIdParams,IFindAccountByPlayerIdResult>(findAccountByPlayerIdIR);


/** 'FindAccountByLogin' parameters type */
export interface IFindAccountByLoginParams {
  login: string;
}

/** 'FindAccountByLogin' return type */
export interface IFindAccountByLoginResult {
  color: string | null;
  display_name: string | null;
  email: string;
  is_admin: boolean;
  password_hash: string;
  player_id: string;
  username: string;
}

/** 'FindAccountByLogin' query type */
export interface IFindAccountByLoginQuery {
  params: IFindAccountByLoginParams;
  result: IFindAccountByLoginResult;
}

const findAccountByLoginIR: any = {"usedParamSet":{"login":true},"params":[{"name":"login","required":true,"transform":{"type":"scalar"},"locs":[{"a":114,"b":120},{"a":150,"b":156}]}],"statement":"SELECT player_id, username, email, password_hash, display_name, color, is_admin\nFROM accounts\nWHERE email = lower(:login!) OR lower(username) = lower(:login!)"};

/**
 * Query generated from SQL:
 * ```
 * SELECT player_id, username, email, password_hash, display_name, color, is_admin
 * FROM accounts
 * WHERE email = lower(:login!) OR lower(username) = lower(:login!)
 * ```
 */
export const findAccountByLogin = new PreparedQuery<IFindAccountByLoginParams,IFindAccountByLoginResult>(findAccountByLoginIR);


/** 'InsertAccount' parameters type */
export interface IInsertAccountParams {
  email: string;
  password_hash: string;
  player_id: string;
  username: string;
}

/** 'InsertAccount' return type */
export interface IInsertAccountResult {
  color: string | null;
  display_name: string | null;
  email: string;
  is_admin: boolean;
  password_hash: string;
  player_id: string;
  username: string;
}

/** 'InsertAccount' query type */
export interface IInsertAccountQuery {
  params: IInsertAccountParams;
  result: IInsertAccountResult;
}

const insertAccountIR: any = {"usedParamSet":{"player_id":true,"username":true,"email":true,"password_hash":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":73,"b":83}]},{"name":"username","required":true,"transform":{"type":"scalar"},"locs":[{"a":86,"b":95}]},{"name":"email","required":true,"transform":{"type":"scalar"},"locs":[{"a":98,"b":104}]},{"name":"password_hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":107,"b":121}]}],"statement":"INSERT INTO accounts (player_id, username, email, password_hash)\nVALUES (:player_id!, :username!, :email!, :password_hash!)\nRETURNING player_id, username, email, password_hash, display_name, color, is_admin"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO accounts (player_id, username, email, password_hash)
 * VALUES (:player_id!, :username!, :email!, :password_hash!)
 * RETURNING player_id, username, email, password_hash, display_name, color, is_admin
 * ```
 */
export const insertAccount = new PreparedQuery<IInsertAccountParams,IInsertAccountResult>(insertAccountIR);


/** 'UpdatePasswordHash' parameters type */
export interface IUpdatePasswordHashParams {
  password_hash: string;
  player_id: string;
}

/** 'UpdatePasswordHash' return type */
export type IUpdatePasswordHashResult = void;

/** 'UpdatePasswordHash' query type */
export interface IUpdatePasswordHashQuery {
  params: IUpdatePasswordHashParams;
  result: IUpdatePasswordHashResult;
}

const updatePasswordHashIR: any = {"usedParamSet":{"password_hash":true,"player_id":true},"params":[{"name":"password_hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":36,"b":50}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":70,"b":80}]}],"statement":"UPDATE accounts\nSET password_hash = :password_hash!\nWHERE player_id = :player_id!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE accounts
 * SET password_hash = :password_hash!
 * WHERE player_id = :player_id!
 * ```
 */
export const updatePasswordHash = new PreparedQuery<IUpdatePasswordHashParams,IUpdatePasswordHashResult>(updatePasswordHashIR);


/** 'UpdateAccountProfile' parameters type */
export interface IUpdateAccountProfileParams {
  color?: string | null | void;
  display_name?: string | null | void;
  player_id: string;
  set_color: boolean;
  set_display_name: boolean;
}

/** 'UpdateAccountProfile' return type */
export interface IUpdateAccountProfileResult {
  color: string | null;
  display_name: string | null;
  email: string;
  is_admin: boolean;
  password_hash: string;
  player_id: string;
  username: string;
}

/** 'UpdateAccountProfile' query type */
export interface IUpdateAccountProfileQuery {
  params: IUpdateAccountProfileParams;
  result: IUpdateAccountProfileResult;
}

const updateAccountProfileIR: any = {"usedParamSet":{"set_display_name":true,"display_name":true,"set_color":true,"color":true,"player_id":true},"params":[{"name":"set_display_name","required":true,"transform":{"type":"scalar"},"locs":[{"a":125,"b":142}]},{"name":"display_name","required":false,"transform":{"type":"scalar"},"locs":[{"a":149,"b":161}]},{"name":"set_color","required":true,"transform":{"type":"scalar"},"locs":[{"a":206,"b":216}]},{"name":"color","required":false,"transform":{"type":"scalar"},"locs":[{"a":223,"b":228}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":263,"b":273}]}],"statement":"-- Each field is only changed when its set_ flag is true, so null can clear it.\nUPDATE accounts\nSET display_name = CASE WHEN :set_display_name! THEN :display_name ELSE display_name END,\n  color = CASE WHEN :set_color! THEN :color ELSE color END\nWHERE player_id = :player_id!\nRETURNING player_id, username, email, password_hash, display_name, color, is_admin"};

/**
 * Query generated from SQL:
 * ```
 * -- Each field is only changed when its set_ flag is true, so null can clear it.
 * UPDATE accounts
 * SET display_name = CASE WHEN :set_display_name! THEN :display_name ELSE display_name END,
 *   color = CASE WHEN :set_color! THEN :color ELSE color END
 * WHERE player_id = :player_id!
 * RETURNING player_id, username, email, password_hash, display_name, color, is_admin
 * ```
 */
export const updateAccountProfile = new PreparedQuery<IUpdateAccountProfileParams,IUpdateAccountProfileResult>(updateAccountProfileIR);


/** 'LockGuestRooms' parameters type */
export interface ILockGuestRoomsParams {
  guest_player_id: string;
}

/** 'LockGuestRooms' return type */
export interface ILockGuestRoomsResult {
  code: string;
  id: string;
  status: string;
}

/** 'LockGuestRooms' query type */
export interface ILockGuestRoomsQuery {
  params: ILockGuestRoomsParams;
  result: ILockGuestRoomsResult;
}

const lockGuestRoomsIR: any = {"usedParamSet":{"guest_player_id":true},"params":[{"name":"guest_player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":424,"b":440},{"a":531,"b":547},{"a":635,"b":651}]}],"statement":"-- Signing in: the rooms in the lobby or finished that the guest played or voted\n-- in, locked in one order, so a ballot, a lobby change or a second sign-in can't\n-- change them partway through. A draft that started first leaves its room out.\nSELECT r.id, r.code, r.status\nFROM rooms r\nWHERE r.status IN ('lobby', 'voting', 'closed')\n  AND (\n    EXISTS (SELECT 1 FROM room_players p WHERE p.room_id = r.id AND p.player_id = :guest_player_id!)\n    -- An owner hosting from the shared display has no seat.\n    OR r.owner_player_id = :guest_player_id!\n    OR EXISTS (SELECT 1 FROM ballots b WHERE b.room_id = r.id AND b.voter_player_id = :guest_player_id!)\n  )\nORDER BY r.id\nFOR UPDATE OF r"};

/**
 * Query generated from SQL:
 * ```
 * -- Signing in: the rooms in the lobby or finished that the guest played or voted
 * -- in, locked in one order, so a ballot, a lobby change or a second sign-in can't
 * -- change them partway through. A draft that started first leaves its room out.
 * SELECT r.id, r.code, r.status
 * FROM rooms r
 * WHERE r.status IN ('lobby', 'voting', 'closed')
 *   AND (
 *     EXISTS (SELECT 1 FROM room_players p WHERE p.room_id = r.id AND p.player_id = :guest_player_id!)
 *     -- An owner hosting from the shared display has no seat.
 *     OR r.owner_player_id = :guest_player_id!
 *     OR EXISTS (SELECT 1 FROM ballots b WHERE b.room_id = r.id AND b.voter_player_id = :guest_player_id!)
 *   )
 * ORDER BY r.id
 * FOR UPDATE OF r
 * ```
 */
export const lockGuestRooms = new PreparedQuery<ILockGuestRoomsParams,ILockGuestRoomsResult>(lockGuestRoomsIR);


/** 'SelectRoomsWithoutPlayer' parameters type */
export interface ISelectRoomsWithoutPlayerParams {
  player_id: string;
  room_ids: stringArray;
}

/** 'SelectRoomsWithoutPlayer' return type */
export interface ISelectRoomsWithoutPlayerResult {
  id: string;
}

/** 'SelectRoomsWithoutPlayer' query type */
export interface ISelectRoomsWithoutPlayerQuery {
  params: ISelectRoomsWithoutPlayerParams;
  result: ISelectRoomsWithoutPlayerResult;
}

const selectRoomsWithoutPlayerIR: any = {"usedParamSet":{"room_ids":true,"player_id":true},"params":[{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":279,"b":288}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":379,"b":389},{"a":481,"b":491}]}],"statement":"-- Of the locked rooms, those the account has no seat and no ballot in. Run after\n-- the lock, so it sees a ballot that committed while it waited. A room the\n-- account is already in stays with the guest: two seats don't merge into one.\nSELECT r.id\nFROM rooms r\nWHERE r.id = ANY(:room_ids!)\n  AND NOT EXISTS (SELECT 1 FROM room_players p WHERE p.room_id = r.id AND p.player_id = :player_id!)\n  AND NOT EXISTS (SELECT 1 FROM ballots b WHERE b.room_id = r.id AND b.voter_player_id = :player_id!)"};

/**
 * Query generated from SQL:
 * ```
 * -- Of the locked rooms, those the account has no seat and no ballot in. Run after
 * -- the lock, so it sees a ballot that committed while it waited. A room the
 * -- account is already in stays with the guest: two seats don't merge into one.
 * SELECT r.id
 * FROM rooms r
 * WHERE r.id = ANY(:room_ids!)
 *   AND NOT EXISTS (SELECT 1 FROM room_players p WHERE p.room_id = r.id AND p.player_id = :player_id!)
 *   AND NOT EXISTS (SELECT 1 FROM ballots b WHERE b.room_id = r.id AND b.voter_player_id = :player_id!)
 * ```
 */
export const selectRoomsWithoutPlayer = new PreparedQuery<ISelectRoomsWithoutPlayerParams,ISelectRoomsWithoutPlayerResult>(selectRoomsWithoutPlayerIR);


/** 'MoveRoomOwner' parameters type */
export interface IMoveRoomOwnerParams {
  from: string;
  room_ids: stringArray;
  to: string;
}

/** 'MoveRoomOwner' return type */
export type IMoveRoomOwnerResult = void;

/** 'MoveRoomOwner' query type */
export interface IMoveRoomOwnerQuery {
  params: IMoveRoomOwnerParams;
  result: IMoveRoomOwnerResult;
}

const moveRoomOwnerIR: any = {"usedParamSet":{"to":true,"room_ids":true,"from":true},"params":[{"name":"to","required":true,"transform":{"type":"scalar"},"locs":[{"a":35,"b":38}]},{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":55,"b":64}]},{"name":"from","required":true,"transform":{"type":"scalar"},"locs":[{"a":89,"b":94}]}],"statement":"UPDATE rooms\nSET owner_player_id = :to!\nWHERE id = ANY(:room_ids!) AND owner_player_id = :from!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE rooms
 * SET owner_player_id = :to!
 * WHERE id = ANY(:room_ids!) AND owner_player_id = :from!
 * ```
 */
export const moveRoomOwner = new PreparedQuery<IMoveRoomOwnerParams,IMoveRoomOwnerResult>(moveRoomOwnerIR);


/** 'MoveSeats' parameters type */
export interface IMoveSeatsParams {
  from: string;
  room_ids: stringArray;
  to: string;
}

/** 'MoveSeats' return type */
export type IMoveSeatsResult = void;

/** 'MoveSeats' query type */
export interface IMoveSeatsQuery {
  params: IMoveSeatsParams;
  result: IMoveSeatsResult;
}

const moveSeatsIR: any = {"usedParamSet":{"to":true,"room_ids":true,"from":true},"params":[{"name":"to","required":true,"transform":{"type":"scalar"},"locs":[{"a":102,"b":105}]},{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":127,"b":136}]},{"name":"from","required":true,"transform":{"type":"scalar"},"locs":[{"a":155,"b":160}]}],"statement":"-- The lineup follows the seat (lineup_picks cascades on update).\nUPDATE room_players\nSET player_id = :to!\nWHERE room_id = ANY(:room_ids!) AND player_id = :from!"};

/**
 * Query generated from SQL:
 * ```
 * -- The lineup follows the seat (lineup_picks cascades on update).
 * UPDATE room_players
 * SET player_id = :to!
 * WHERE room_id = ANY(:room_ids!) AND player_id = :from!
 * ```
 */
export const moveSeats = new PreparedQuery<IMoveSeatsParams,IMoveSeatsResult>(moveSeatsIR);


/** 'MoveBallots' parameters type */
export interface IMoveBallotsParams {
  from: string;
  room_ids: stringArray;
  to: string;
}

/** 'MoveBallots' return type */
export type IMoveBallotsResult = void;

/** 'MoveBallots' query type */
export interface IMoveBallotsQuery {
  params: IMoveBallotsParams;
  result: IMoveBallotsResult;
}

const moveBallotsIR: any = {"usedParamSet":{"to":true,"room_ids":true,"from":true},"params":[{"name":"to","required":true,"transform":{"type":"scalar"},"locs":[{"a":92,"b":95}]},{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":117,"b":126}]},{"name":"from","required":true,"transform":{"type":"scalar"},"locs":[{"a":151,"b":156}]}],"statement":"-- The guest's own ballots, a player's or the crowd's.\nUPDATE ballots\nSET voter_player_id = :to!\nWHERE room_id = ANY(:room_ids!) AND voter_player_id = :from!"};

/**
 * Query generated from SQL:
 * ```
 * -- The guest's own ballots, a player's or the crowd's.
 * UPDATE ballots
 * SET voter_player_id = :to!
 * WHERE room_id = ANY(:room_ids!) AND voter_player_id = :from!
 * ```
 */
export const moveBallots = new PreparedQuery<IMoveBallotsParams,IMoveBallotsResult>(moveBallotsIR);


/** 'MoveRankings' parameters type */
export interface IMoveRankingsParams {
  from: string;
  room_ids: stringArray;
  to: string;
}

/** 'MoveRankings' return type */
export type IMoveRankingsResult = void;

/** 'MoveRankings' query type */
export interface IMoveRankingsQuery {
  params: IMoveRankingsParams;
  result: IMoveRankingsResult;
}

const moveRankingsIR: any = {"usedParamSet":{"from":true,"to":true,"room_ids":true},"params":[{"name":"from","required":true,"transform":{"type":"scalar"},"locs":[{"a":182,"b":187},{"a":294,"b":299}]},{"name":"to","required":true,"transform":{"type":"scalar"},"locs":[{"a":204,"b":207}]},{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":244,"b":253}]}],"statement":"-- Everyone's ballots name lineups by player ID. A UUID only ever matches itself,\n-- so replacing it in the text is exact.\nUPDATE ballots\nSET ranking = replace(ranking::text, '\"' || :from! || '\"', '\"' || :to! || '\"')::jsonb\nWHERE room_id = ANY(:room_ids!) AND ranking @> jsonb_build_array(CAST(:from! AS text))"};

/**
 * Query generated from SQL:
 * ```
 * -- Everyone's ballots name lineups by player ID. A UUID only ever matches itself,
 * -- so replacing it in the text is exact.
 * UPDATE ballots
 * SET ranking = replace(ranking::text, '"' || :from! || '"', '"' || :to! || '"')::jsonb
 * WHERE room_id = ANY(:room_ids!) AND ranking @> jsonb_build_array(CAST(:from! AS text))
 * ```
 */
export const moveRankings = new PreparedQuery<IMoveRankingsParams,IMoveRankingsResult>(moveRankingsIR);


/** 'MoveAbstentions' parameters type */
export interface IMoveAbstentionsParams {
  from: string;
  room_ids: stringArray;
  to: string;
}

/** 'MoveAbstentions' return type */
export type IMoveAbstentionsResult = void;

/** 'MoveAbstentions' query type */
export interface IMoveAbstentionsQuery {
  params: IMoveAbstentionsParams;
  result: IMoveAbstentionsResult;
}

const moveAbstentionsIR: any = {"usedParamSet":{"to":true,"room_ids":true,"from":true},"params":[{"name":"to","required":true,"transform":{"type":"scalar"},"locs":[{"a":35,"b":38}]},{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":60,"b":69}]},{"name":"from","required":true,"transform":{"type":"scalar"},"locs":[{"a":88,"b":93}]}],"statement":"UPDATE abstentions\nSET player_id = :to!\nWHERE room_id = ANY(:room_ids!) AND player_id = :from!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE abstentions
 * SET player_id = :to!
 * WHERE room_id = ANY(:room_ids!) AND player_id = :from!
 * ```
 */
export const moveAbstentions = new PreparedQuery<IMoveAbstentionsParams,IMoveAbstentionsResult>(moveAbstentionsIR);


/** 'MoveDraftState' parameters type */
export interface IMoveDraftStateParams {
  from: string;
  room_ids: stringArray;
  to: string;
}

/** 'MoveDraftState' return type */
export type IMoveDraftStateResult = void;

/** 'MoveDraftState' query type */
export interface IMoveDraftStateQuery {
  params: IMoveDraftStateParams;
  result: IMoveDraftStateResult;
}

const moveDraftStateIR: any = {"usedParamSet":{"from":true,"to":true,"room_ids":true},"params":[{"name":"from","required":true,"transform":{"type":"scalar"},"locs":[{"a":132,"b":137},{"a":230,"b":235}]},{"name":"to","required":true,"transform":{"type":"scalar"},"locs":[{"a":154,"b":157}]},{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":194,"b":203}]}],"statement":"-- The draft's state and log name players too, so a replay still adds up.\nUPDATE room_state\nSET state = replace(state::text, '\"' || :from! || '\"', '\"' || :to! || '\"')::jsonb\nWHERE room_id = ANY(:room_ids!) AND strpos(state::text, :from!) > 0"};

/**
 * Query generated from SQL:
 * ```
 * -- The draft's state and log name players too, so a replay still adds up.
 * UPDATE room_state
 * SET state = replace(state::text, '"' || :from! || '"', '"' || :to! || '"')::jsonb
 * WHERE room_id = ANY(:room_ids!) AND strpos(state::text, :from!) > 0
 * ```
 */
export const moveDraftState = new PreparedQuery<IMoveDraftStateParams,IMoveDraftStateResult>(moveDraftStateIR);


/** 'MoveDraftEvents' parameters type */
export interface IMoveDraftEventsParams {
  from: string;
  room_ids: stringArray;
  to: string;
}

/** 'MoveDraftEvents' return type */
export type IMoveDraftEventsResult = void;

/** 'MoveDraftEvents' query type */
export interface IMoveDraftEventsQuery {
  params: IMoveDraftEventsParams;
  result: IMoveDraftEventsResult;
}

const moveDraftEventsIR: any = {"usedParamSet":{"from":true,"to":true,"room_ids":true},"params":[{"name":"from","required":true,"transform":{"type":"scalar"},"locs":[{"a":63,"b":68},{"a":163,"b":168}]},{"name":"to","required":true,"transform":{"type":"scalar"},"locs":[{"a":85,"b":88}]},{"name":"room_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":125,"b":134}]}],"statement":"UPDATE room_events\nSET payload = replace(payload::text, '\"' || :from! || '\"', '\"' || :to! || '\"')::jsonb\nWHERE room_id = ANY(:room_ids!) AND strpos(payload::text, :from!) > 0"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE room_events
 * SET payload = replace(payload::text, '"' || :from! || '"', '"' || :to! || '"')::jsonb
 * WHERE room_id = ANY(:room_ids!) AND strpos(payload::text, :from!) > 0
 * ```
 */
export const moveDraftEvents = new PreparedQuery<IMoveDraftEventsParams,IMoveDraftEventsResult>(moveDraftEventsIR);


/** 'CountRecentResets' parameters type */
export interface ICountRecentResetsParams {
  player_id: string;
  since: DateOrString;
}

/** 'CountRecentResets' return type */
export interface ICountRecentResetsResult {
  sent: number | null;
}

/** 'CountRecentResets' query type */
export interface ICountRecentResetsQuery {
  params: ICountRecentResetsParams;
  result: ICountRecentResetsResult;
}

const countRecentResetsIR: any = {"usedParamSet":{"player_id":true,"since":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":218,"b":228}]},{"name":"since","required":true,"transform":{"type":"scalar"},"locs":[{"a":248,"b":254}]}],"statement":"-- Links sent to the account since :since. Only links actually sent are rows, so\n-- asking for accounts that don't exist counts toward nothing.\nSELECT count(*)::int AS sent\nFROM password_reset_tokens\nWHERE player_id = :player_id! AND created_at >= :since!"};

/**
 * Query generated from SQL:
 * ```
 * -- Links sent to the account since :since. Only links actually sent are rows, so
 * -- asking for accounts that don't exist counts toward nothing.
 * SELECT count(*)::int AS sent
 * FROM password_reset_tokens
 * WHERE player_id = :player_id! AND created_at >= :since!
 * ```
 */
export const countRecentResets = new PreparedQuery<ICountRecentResetsParams,ICountRecentResetsResult>(countRecentResetsIR);


/** 'InsertResetToken' parameters type */
export interface IInsertResetTokenParams {
  created_at: DateOrString;
  expires_at: DateOrString;
  player_id: string;
  token_hash: string;
}

/** 'InsertResetToken' return type */
export interface IInsertResetTokenResult {
  id: number;
}

/** 'InsertResetToken' query type */
export interface IInsertResetTokenQuery {
  params: IInsertResetTokenParams;
  result: IInsertResetTokenResult;
}

const insertResetTokenIR: any = {"usedParamSet":{"player_id":true,"token_hash":true,"created_at":true,"expires_at":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":90,"b":100}]},{"name":"token_hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":103,"b":114}]},{"name":"created_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":117,"b":128}]},{"name":"expires_at","required":true,"transform":{"type":"scalar"},"locs":[{"a":131,"b":142}]}],"statement":"INSERT INTO password_reset_tokens (player_id, token_hash, created_at, expires_at)\nVALUES (:player_id!, :token_hash!, :created_at!, :expires_at!)\nRETURNING id"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO password_reset_tokens (player_id, token_hash, created_at, expires_at)
 * VALUES (:player_id!, :token_hash!, :created_at!, :expires_at!)
 * RETURNING id
 * ```
 */
export const insertResetToken = new PreparedQuery<IInsertResetTokenParams,IInsertResetTokenResult>(insertResetTokenIR);


/** 'IsResetUsable' parameters type */
export interface IIsResetUsableParams {
  now: DateOrString;
  token_hash: string;
}

/** 'IsResetUsable' return type */
export interface IIsResetUsableResult {
  usable: number | null;
}

/** 'IsResetUsable' query type */
export interface IIsResetUsableQuery {
  params: IIsResetUsableParams;
  result: IIsResetUsableResult;
}

const isResetUsableIR: any = {"usedParamSet":{"token_hash":true,"now":true},"params":[{"name":"token_hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":65,"b":76}]},{"name":"now","required":true,"transform":{"type":"scalar"},"locs":[{"a":115,"b":119}]}],"statement":"SELECT 1 AS usable\nFROM password_reset_tokens\nWHERE token_hash = :token_hash! AND used_at IS NULL AND expires_at > :now!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT 1 AS usable
 * FROM password_reset_tokens
 * WHERE token_hash = :token_hash! AND used_at IS NULL AND expires_at > :now!
 * ```
 */
export const isResetUsable = new PreparedQuery<IIsResetUsableParams,IIsResetUsableResult>(isResetUsableIR);


/** 'ClaimResetToken' parameters type */
export interface IClaimResetTokenParams {
  now: DateOrString;
  token_hash: string;
}

/** 'ClaimResetToken' return type */
export interface IClaimResetTokenResult {
  player_id: string;
}

/** 'ClaimResetToken' query type */
export interface IClaimResetTokenQuery {
  params: IClaimResetTokenParams;
  result: IClaimResetTokenResult;
}

const claimResetTokenIR: any = {"usedParamSet":{"now":true,"token_hash":true},"params":[{"name":"now","required":true,"transform":{"type":"scalar"},"locs":[{"a":204,"b":208},{"a":279,"b":283}]},{"name":"token_hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":229,"b":240}]}],"statement":"-- Spends the link, if it's still good. The conditional update is what holds when\n-- the same link is submitted twice at once: only one of them gets a row back.\nUPDATE password_reset_tokens\nSET used_at = :now!\nWHERE token_hash = :token_hash! AND used_at IS NULL AND expires_at > :now!\nRETURNING player_id"};

/**
 * Query generated from SQL:
 * ```
 * -- Spends the link, if it's still good. The conditional update is what holds when
 * -- the same link is submitted twice at once: only one of them gets a row back.
 * UPDATE password_reset_tokens
 * SET used_at = :now!
 * WHERE token_hash = :token_hash! AND used_at IS NULL AND expires_at > :now!
 * RETURNING player_id
 * ```
 */
export const claimResetToken = new PreparedQuery<IClaimResetTokenParams,IClaimResetTokenResult>(claimResetTokenIR);


/** 'ResetPassword' parameters type */
export interface IResetPasswordParams {
  now: DateOrString;
  password_hash: string;
  player_id: string;
}

/** 'ResetPassword' return type */
export interface IResetPasswordResult {
  color: string | null;
  display_name: string | null;
  email: string;
  is_admin: boolean;
  password_hash: string;
  player_id: string;
  username: string;
}

/** 'ResetPassword' query type */
export interface IResetPasswordQuery {
  params: IResetPasswordParams;
  result: IResetPasswordResult;
}

const resetPasswordIR: any = {"usedParamSet":{"now":true,"player_id":true,"password_hash":true},"params":[{"name":"now","required":true,"transform":{"type":"scalar"},"locs":[{"a":183,"b":187}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":209,"b":219},{"a":313,"b":323}]},{"name":"password_hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":279,"b":293}]}],"statement":"-- Sets the password and spends every other link still out for the account, so an\n-- older email can't undo the change.\nWITH spent AS (\n  UPDATE password_reset_tokens\n  SET used_at = :now!\n  WHERE player_id = :player_id! AND used_at IS NULL\n)\nUPDATE accounts\nSET password_hash = :password_hash!\nWHERE player_id = :player_id!\nRETURNING player_id, username, email, password_hash, display_name, color, is_admin"};

/**
 * Query generated from SQL:
 * ```
 * -- Sets the password and spends every other link still out for the account, so an
 * -- older email can't undo the change.
 * WITH spent AS (
 *   UPDATE password_reset_tokens
 *   SET used_at = :now!
 *   WHERE player_id = :player_id! AND used_at IS NULL
 * )
 * UPDATE accounts
 * SET password_hash = :password_hash!
 * WHERE player_id = :player_id!
 * RETURNING player_id, username, email, password_hash, display_name, color, is_admin
 * ```
 */
export const resetPassword = new PreparedQuery<IResetPasswordParams,IResetPasswordResult>(resetPasswordIR);


