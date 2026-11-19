/** Types generated for queries found in "src/db/queries/accounts.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'FindAccountByPlayerId' parameters type */
export interface IFindAccountByPlayerIdParams {
  player_id: string;
}

/** 'FindAccountByPlayerId' return type */
export interface IFindAccountByPlayerIdResult {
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

const findAccountByPlayerIdIR: any = {"usedParamSet":{"player_id":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":105,"b":115}]}],"statement":"SELECT player_id, username, email, password_hash, display_name, is_admin\nFROM accounts\nWHERE player_id = :player_id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT player_id, username, email, password_hash, display_name, is_admin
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

const findAccountByLoginIR: any = {"usedParamSet":{"login":true},"params":[{"name":"login","required":true,"transform":{"type":"scalar"},"locs":[{"a":107,"b":113},{"a":143,"b":149}]}],"statement":"SELECT player_id, username, email, password_hash, display_name, is_admin\nFROM accounts\nWHERE email = lower(:login!) OR lower(username) = lower(:login!)"};

/**
 * Query generated from SQL:
 * ```
 * SELECT player_id, username, email, password_hash, display_name, is_admin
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

const insertAccountIR: any = {"usedParamSet":{"player_id":true,"username":true,"email":true,"password_hash":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":73,"b":83}]},{"name":"username","required":true,"transform":{"type":"scalar"},"locs":[{"a":86,"b":95}]},{"name":"email","required":true,"transform":{"type":"scalar"},"locs":[{"a":98,"b":104}]},{"name":"password_hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":107,"b":121}]}],"statement":"INSERT INTO accounts (player_id, username, email, password_hash)\nVALUES (:player_id!, :username!, :email!, :password_hash!)\nRETURNING player_id, username, email, password_hash, display_name, is_admin"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO accounts (player_id, username, email, password_hash)
 * VALUES (:player_id!, :username!, :email!, :password_hash!)
 * RETURNING player_id, username, email, password_hash, display_name, is_admin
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


/** 'UpdateDisplayName' parameters type */
export interface IUpdateDisplayNameParams {
  display_name?: string | null | void;
  player_id: string;
}

/** 'UpdateDisplayName' return type */
export interface IUpdateDisplayNameResult {
  display_name: string | null;
  email: string;
  is_admin: boolean;
  password_hash: string;
  player_id: string;
  username: string;
}

/** 'UpdateDisplayName' query type */
export interface IUpdateDisplayNameQuery {
  params: IUpdateDisplayNameParams;
  result: IUpdateDisplayNameResult;
}

const updateDisplayNameIR: any = {"usedParamSet":{"display_name":true,"player_id":true},"params":[{"name":"display_name","required":false,"transform":{"type":"scalar"},"locs":[{"a":35,"b":47}]},{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":67,"b":77}]}],"statement":"UPDATE accounts\nSET display_name = :display_name\nWHERE player_id = :player_id!\nRETURNING player_id, username, email, password_hash, display_name, is_admin"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE accounts
 * SET display_name = :display_name
 * WHERE player_id = :player_id!
 * RETURNING player_id, username, email, password_hash, display_name, is_admin
 * ```
 */
export const updateDisplayName = new PreparedQuery<IUpdateDisplayNameParams,IUpdateDisplayNameResult>(updateDisplayNameIR);


