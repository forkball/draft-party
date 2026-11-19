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


