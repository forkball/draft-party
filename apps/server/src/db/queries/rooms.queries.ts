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


