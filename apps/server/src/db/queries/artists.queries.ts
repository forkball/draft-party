/** Types generated for queries found in "src/db/queries/artists.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

/** 'InsertArtistSuggestion' parameters type */
export interface IInsertArtistSuggestionParams {
  artist_id?: string | null | void;
  artist_name?: string | null | void;
  current_tier?: number | null | void;
  kind: string;
  note?: string | null | void;
  player_id: string;
  suggested_tier?: number | null | void;
}

/** 'InsertArtistSuggestion' return type */
export interface IInsertArtistSuggestionResult {
  id: string;
}

/** 'InsertArtistSuggestion' query type */
export interface IInsertArtistSuggestionQuery {
  params: IInsertArtistSuggestionParams;
  result: IInsertArtistSuggestionResult;
}

const insertArtistSuggestionIR: any = {"usedParamSet":{"player_id":true,"kind":true,"artist_id":true,"artist_name":true,"current_tier":true,"suggested_tier":true,"note":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":121,"b":131}]},{"name":"kind","required":true,"transform":{"type":"scalar"},"locs":[{"a":134,"b":139}]},{"name":"artist_id","required":false,"transform":{"type":"scalar"},"locs":[{"a":142,"b":151}]},{"name":"artist_name","required":false,"transform":{"type":"scalar"},"locs":[{"a":154,"b":165}]},{"name":"current_tier","required":false,"transform":{"type":"scalar"},"locs":[{"a":168,"b":180}]},{"name":"suggested_tier","required":false,"transform":{"type":"scalar"},"locs":[{"a":183,"b":197}]},{"name":"note","required":false,"transform":{"type":"scalar"},"locs":[{"a":200,"b":204}]}],"statement":"INSERT INTO artist_suggestions\n  (player_id, kind, artist_id, artist_name, current_tier, suggested_tier, note)\nVALUES\n  (:player_id!, :kind!, :artist_id, :artist_name, :current_tier, :suggested_tier, :note)\nRETURNING id"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO artist_suggestions
 *   (player_id, kind, artist_id, artist_name, current_tier, suggested_tier, note)
 * VALUES
 *   (:player_id!, :kind!, :artist_id, :artist_name, :current_tier, :suggested_tier, :note)
 * RETURNING id
 * ```
 */
export const insertArtistSuggestion = new PreparedQuery<IInsertArtistSuggestionParams,IInsertArtistSuggestionResult>(insertArtistSuggestionIR);


/** 'ListArtistSuggestions' parameters type */
export interface IListArtistSuggestionsParams {
  limit: number;
  status: string;
}

/** 'ListArtistSuggestions' return type */
export interface IListArtistSuggestionsResult {
  artist_id: string | null;
  artist_name: string | null;
  created_at: Date;
  current_tier: number | null;
  id: string;
  kind: string;
  note: string | null;
  status: string;
  suggested_tier: number | null;
  username: string | null;
}

/** 'ListArtistSuggestions' query type */
export interface IListArtistSuggestionsQuery {
  params: IListArtistSuggestionsParams;
  result: IListArtistSuggestionsResult;
}

const listArtistSuggestionsIR: any = {"usedParamSet":{"status":true,"limit":true},"params":[{"name":"status","required":true,"transform":{"type":"scalar"},"locs":[{"a":236,"b":243}]},{"name":"limit","required":true,"transform":{"type":"scalar"},"locs":[{"a":278,"b":284}]}],"statement":"SELECT s.id, s.kind, s.artist_id, s.artist_name, s.current_tier, s.suggested_tier, s.note,\n  s.status, s.created_at, a.username AS \"username?\"\nFROM artist_suggestions s\nLEFT JOIN accounts a ON a.player_id = s.player_id\nWHERE s.status = :status!\nORDER BY s.created_at DESC\nLIMIT :limit!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT s.id, s.kind, s.artist_id, s.artist_name, s.current_tier, s.suggested_tier, s.note,
 *   s.status, s.created_at, a.username AS "username?"
 * FROM artist_suggestions s
 * LEFT JOIN accounts a ON a.player_id = s.player_id
 * WHERE s.status = :status!
 * ORDER BY s.created_at DESC
 * LIMIT :limit!
 * ```
 */
export const listArtistSuggestions = new PreparedQuery<IListArtistSuggestionsParams,IListArtistSuggestionsResult>(listArtistSuggestionsIR);


/** 'SetArtistSuggestionStatus' parameters type */
export interface ISetArtistSuggestionStatusParams {
  id: string;
  status: string;
}

/** 'SetArtistSuggestionStatus' return type */
export interface ISetArtistSuggestionStatusResult {
  id: string;
}

/** 'SetArtistSuggestionStatus' query type */
export interface ISetArtistSuggestionStatusQuery {
  params: ISetArtistSuggestionStatusParams;
  result: ISetArtistSuggestionStatusResult;
}

const setArtistSuggestionStatusIR: any = {"usedParamSet":{"status":true,"id":true},"params":[{"name":"status","required":true,"transform":{"type":"scalar"},"locs":[{"a":39,"b":46}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":59,"b":62}]}],"statement":"UPDATE artist_suggestions\nSET status = :status!\nWHERE id = :id!\nRETURNING id"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE artist_suggestions
 * SET status = :status!
 * WHERE id = :id!
 * RETURNING id
 * ```
 */
export const setArtistSuggestionStatus = new PreparedQuery<ISetArtistSuggestionStatusParams,ISetArtistSuggestionStatusResult>(setArtistSuggestionStatusIR);


/** 'GetArtistSuggestionForUpdate' parameters type */
export interface IGetArtistSuggestionForUpdateParams {
  id: string;
}

/** 'GetArtistSuggestionForUpdate' return type */
export interface IGetArtistSuggestionForUpdateResult {
  artist_id: string | null;
  artist_name: string | null;
  id: string;
  kind: string;
  status: string;
  suggested_tier: number | null;
}

/** 'GetArtistSuggestionForUpdate' query type */
export interface IGetArtistSuggestionForUpdateQuery {
  params: IGetArtistSuggestionForUpdateParams;
  result: IGetArtistSuggestionForUpdateResult;
}

const getArtistSuggestionForUpdateIR: any = {"usedParamSet":{"id":true},"params":[{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":99,"b":102}]}],"statement":"SELECT id, kind, artist_id, artist_name, suggested_tier, status\nFROM artist_suggestions\nWHERE id = :id!\nFOR UPDATE"};

/**
 * Query generated from SQL:
 * ```
 * SELECT id, kind, artist_id, artist_name, suggested_tier, status
 * FROM artist_suggestions
 * WHERE id = :id!
 * FOR UPDATE
 * ```
 */
export const getArtistSuggestionForUpdate = new PreparedQuery<IGetArtistSuggestionForUpdateParams,IGetArtistSuggestionForUpdateResult>(getArtistSuggestionForUpdateIR);


/** 'ListCatalogEdits' parameters type */
export type IListCatalogEditsParams = void;

/** 'ListCatalogEdits' return type */
export interface IListCatalogEditsResult {
  artist_id: string;
  kind: string;
  name: string | null;
  suggestion_id: string;
  tier: number | null;
}

/** 'ListCatalogEdits' query type */
export interface IListCatalogEditsQuery {
  params: IListCatalogEditsParams;
  result: IListCatalogEditsResult;
}

const listCatalogEditsIR: any = {"usedParamSet":{},"params":[],"statement":"SELECT suggestion_id, kind, artist_id, name, tier\nFROM catalog_edits\nORDER BY id"};

/**
 * Query generated from SQL:
 * ```
 * SELECT suggestion_id, kind, artist_id, name, tier
 * FROM catalog_edits
 * ORDER BY id
 * ```
 */
export const listCatalogEdits = new PreparedQuery<IListCatalogEditsParams,IListCatalogEditsResult>(listCatalogEditsIR);


/** 'InsertCatalogEdit' parameters type */
export interface IInsertCatalogEditParams {
  artist_id: string;
  kind: string;
  name?: string | null | void;
  suggestion_id: string;
  tier?: number | null | void;
}

/** 'InsertCatalogEdit' return type */
export type IInsertCatalogEditResult = void;

/** 'InsertCatalogEdit' query type */
export interface IInsertCatalogEditQuery {
  params: IInsertCatalogEditParams;
  result: IInsertCatalogEditResult;
}

const insertCatalogEditIR: any = {"usedParamSet":{"suggestion_id":true,"kind":true,"artist_id":true,"name":true,"tier":true},"params":[{"name":"suggestion_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":79,"b":93}]},{"name":"kind","required":true,"transform":{"type":"scalar"},"locs":[{"a":96,"b":101}]},{"name":"artist_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":104,"b":114}]},{"name":"name","required":false,"transform":{"type":"scalar"},"locs":[{"a":117,"b":121}]},{"name":"tier","required":false,"transform":{"type":"scalar"},"locs":[{"a":124,"b":128}]}],"statement":"INSERT INTO catalog_edits (suggestion_id, kind, artist_id, name, tier)\nVALUES (:suggestion_id!, :kind!, :artist_id!, :name, :tier)"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO catalog_edits (suggestion_id, kind, artist_id, name, tier)
 * VALUES (:suggestion_id!, :kind!, :artist_id!, :name, :tier)
 * ```
 */
export const insertCatalogEdit = new PreparedQuery<IInsertCatalogEditParams,IInsertCatalogEditResult>(insertCatalogEditIR);


/** 'DeleteCatalogEdit' parameters type */
export interface IDeleteCatalogEditParams {
  suggestion_id: string;
}

/** 'DeleteCatalogEdit' return type */
export interface IDeleteCatalogEditResult {
  id: number;
}

/** 'DeleteCatalogEdit' query type */
export interface IDeleteCatalogEditQuery {
  params: IDeleteCatalogEditParams;
  result: IDeleteCatalogEditResult;
}

const deleteCatalogEditIR: any = {"usedParamSet":{"suggestion_id":true},"params":[{"name":"suggestion_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":48,"b":62}]}],"statement":"DELETE FROM catalog_edits\nWHERE suggestion_id = :suggestion_id!\nRETURNING id"};

/**
 * Query generated from SQL:
 * ```
 * DELETE FROM catalog_edits
 * WHERE suggestion_id = :suggestion_id!
 * RETURNING id
 * ```
 */
export const deleteCatalogEdit = new PreparedQuery<IDeleteCatalogEditParams,IDeleteCatalogEditResult>(deleteCatalogEditIR);


