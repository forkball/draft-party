/** Types generated for queries found in "src/db/queries/artists.sql" */
import { PreparedQuery } from '@pgtyped/runtime';

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

export type numberArray = (number)[];

export type stringArray = (string)[];

/** 'InsertArtistSuggestion' parameters type */
export interface IInsertArtistSuggestionParams {
  artist_id?: string | null | void;
  artist_name?: string | null | void;
  current_genres?: stringArray | null | void;
  current_tier?: number | null | void;
  kind: string;
  note?: string | null | void;
  player_id: string;
  suggested_genres?: stringArray | null | void;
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

const insertArtistSuggestionIR: any = {"usedParamSet":{"player_id":true,"kind":true,"artist_id":true,"artist_name":true,"current_tier":true,"suggested_tier":true,"current_genres":true,"suggested_genres":true,"note":true},"params":[{"name":"player_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":159,"b":169}]},{"name":"kind","required":true,"transform":{"type":"scalar"},"locs":[{"a":172,"b":177}]},{"name":"artist_id","required":false,"transform":{"type":"scalar"},"locs":[{"a":180,"b":189}]},{"name":"artist_name","required":false,"transform":{"type":"scalar"},"locs":[{"a":192,"b":203}]},{"name":"current_tier","required":false,"transform":{"type":"scalar"},"locs":[{"a":206,"b":218}]},{"name":"suggested_tier","required":false,"transform":{"type":"scalar"},"locs":[{"a":221,"b":235}]},{"name":"current_genres","required":false,"transform":{"type":"scalar"},"locs":[{"a":242,"b":256}]},{"name":"suggested_genres","required":false,"transform":{"type":"scalar"},"locs":[{"a":259,"b":275}]},{"name":"note","required":false,"transform":{"type":"scalar"},"locs":[{"a":278,"b":282}]}],"statement":"INSERT INTO artist_suggestions\n  (player_id, kind, artist_id, artist_name, current_tier, suggested_tier, current_genres,\n    suggested_genres, note)\nVALUES\n  (:player_id!, :kind!, :artist_id, :artist_name, :current_tier, :suggested_tier,\n    :current_genres, :suggested_genres, :note)\nRETURNING id"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO artist_suggestions
 *   (player_id, kind, artist_id, artist_name, current_tier, suggested_tier, current_genres,
 *     suggested_genres, note)
 * VALUES
 *   (:player_id!, :kind!, :artist_id, :artist_name, :current_tier, :suggested_tier,
 *     :current_genres, :suggested_genres, :note)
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
  current_genres: stringArray | null;
  current_tier: number | null;
  id: string;
  kind: string;
  note: string | null;
  status: string;
  suggested_genres: stringArray | null;
  suggested_tier: number | null;
  username: string | null;
}

/** 'ListArtistSuggestions' query type */
export interface IListArtistSuggestionsQuery {
  params: IListArtistSuggestionsParams;
  result: IListArtistSuggestionsResult;
}

const listArtistSuggestionsIR: any = {"usedParamSet":{"status":true,"limit":true},"params":[{"name":"status","required":true,"transform":{"type":"scalar"},"locs":[{"a":274,"b":281}]},{"name":"limit","required":true,"transform":{"type":"scalar"},"locs":[{"a":316,"b":322}]}],"statement":"SELECT s.id, s.kind, s.artist_id, s.artist_name, s.current_tier, s.suggested_tier,\n  s.current_genres, s.suggested_genres, s.note, s.status, s.created_at, a.username AS \"username?\"\nFROM artist_suggestions s\nLEFT JOIN accounts a ON a.player_id = s.player_id\nWHERE s.status = :status!\nORDER BY s.created_at DESC\nLIMIT :limit!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT s.id, s.kind, s.artist_id, s.artist_name, s.current_tier, s.suggested_tier,
 *   s.current_genres, s.suggested_genres, s.note, s.status, s.created_at, a.username AS "username?"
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
  suggested_genres: stringArray | null;
  suggested_tier: number | null;
}

/** 'GetArtistSuggestionForUpdate' query type */
export interface IGetArtistSuggestionForUpdateQuery {
  params: IGetArtistSuggestionForUpdateParams;
  result: IGetArtistSuggestionForUpdateResult;
}

const getArtistSuggestionForUpdateIR: any = {"usedParamSet":{"id":true},"params":[{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":117,"b":120}]}],"statement":"SELECT id, kind, artist_id, artist_name, suggested_tier, suggested_genres, status\nFROM artist_suggestions\nWHERE id = :id!\nFOR UPDATE"};

/**
 * Query generated from SQL:
 * ```
 * SELECT id, kind, artist_id, artist_name, suggested_tier, suggested_genres, status
 * FROM artist_suggestions
 * WHERE id = :id!
 * FOR UPDATE
 * ```
 */
export const getArtistSuggestionForUpdate = new PreparedQuery<IGetArtistSuggestionForUpdateParams,IGetArtistSuggestionForUpdateResult>(getArtistSuggestionForUpdateIR);


/** 'ListCatalogEditsToCarryOver' parameters type */
export type IListCatalogEditsToCarryOverParams = void;

/** 'ListCatalogEditsToCarryOver' return type */
export interface IListCatalogEditsToCarryOverResult {
  artist_id: string;
  kind: string;
  name: string | null;
  suggested_name: string | null;
  suggestion_id: string;
  tier: number | null;
}

/** 'ListCatalogEditsToCarryOver' query type */
export interface IListCatalogEditsToCarryOverQuery {
  params: IListCatalogEditsToCarryOverParams;
  result: IListCatalogEditsToCarryOverResult;
}

const listCatalogEditsToCarryOverIR: any = {"usedParamSet":{},"params":[],"statement":"SELECT e.suggestion_id, e.kind, e.artist_id, e.name, e.tier, s.artist_name AS \"suggested_name?\"\nFROM catalog_edits e\nJOIN artist_suggestions s ON s.id = e.suggestion_id\nORDER BY e.id"};

/**
 * Query generated from SQL:
 * ```
 * SELECT e.suggestion_id, e.kind, e.artist_id, e.name, e.tier, s.artist_name AS "suggested_name?"
 * FROM catalog_edits e
 * JOIN artist_suggestions s ON s.id = e.suggestion_id
 * ORDER BY e.id
 * ```
 */
export const listCatalogEditsToCarryOver = new PreparedQuery<IListCatalogEditsToCarryOverParams,IListCatalogEditsToCarryOverResult>(listCatalogEditsToCarryOverIR);


/** 'LatestCatalogImport' parameters type */
export type ILatestCatalogImportParams = void;

/** 'LatestCatalogImport' return type */
export interface ILatestCatalogImportResult {
  hash: string;
}

/** 'LatestCatalogImport' query type */
export interface ILatestCatalogImportQuery {
  params: ILatestCatalogImportParams;
  result: ILatestCatalogImportResult;
}

const latestCatalogImportIR: any = {"usedParamSet":{},"params":[],"statement":"SELECT hash FROM catalog_imports ORDER BY id DESC LIMIT 1"};

/**
 * Query generated from SQL:
 * ```
 * SELECT hash FROM catalog_imports ORDER BY id DESC LIMIT 1
 * ```
 */
export const latestCatalogImport = new PreparedQuery<ILatestCatalogImportParams,ILatestCatalogImportResult>(latestCatalogImportIR);


/** 'InsertCatalogImport' parameters type */
export interface IInsertCatalogImportParams {
  artists: number;
  hash: string;
}

/** 'InsertCatalogImport' return type */
export type IInsertCatalogImportResult = void;

/** 'InsertCatalogImport' query type */
export interface IInsertCatalogImportQuery {
  params: IInsertCatalogImportParams;
  result: IInsertCatalogImportResult;
}

const insertCatalogImportIR: any = {"usedParamSet":{"hash":true,"artists":true},"params":[{"name":"hash","required":true,"transform":{"type":"scalar"},"locs":[{"a":52,"b":57}]},{"name":"artists","required":true,"transform":{"type":"scalar"},"locs":[{"a":60,"b":68}]}],"statement":"INSERT INTO catalog_imports (hash, artists) VALUES (:hash!, :artists!)"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO catalog_imports (hash, artists) VALUES (:hash!, :artists!)
 * ```
 */
export const insertCatalogImport = new PreparedQuery<IInsertCatalogImportParams,IInsertCatalogImportResult>(insertCatalogImportIR);


/** 'UpsertImportedArtists' parameters type */
export interface IUpsertImportedArtistsParams {
  artists: Json;
}

/** 'UpsertImportedArtists' return type */
export type IUpsertImportedArtistsResult = void;

/** 'UpsertImportedArtists' query type */
export interface IUpsertImportedArtistsQuery {
  params: IUpsertImportedArtistsParams;
  result: IUpsertImportedArtistsResult;
}

const upsertImportedArtistsIR: any = {"usedParamSet":{"artists":true},"params":[{"name":"artists","required":true,"transform":{"type":"scalar"},"locs":[{"a":241,"b":249}]}],"statement":"INSERT INTO artists\n  (id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check,\n    import_years, imported)\nSELECT a.id, a.name, a.listeners, a.genres, a.deezer, a.deezer_check, a.years, true\nFROM jsonb_to_recordset(:artists!)\n  AS a (id text, name text, listeners bigint, genres text[], deezer bigint, deezer_check text,\n    years int[])\nON CONFLICT (id) DO UPDATE SET\n  lastfm_name = excluded.lastfm_name,\n  listeners = excluded.listeners,\n  lastfm_genres = excluded.lastfm_genres,\n  import_deezer_id = excluded.import_deezer_id,\n  import_deezer_check = excluded.import_deezer_check,\n  import_years = excluded.import_years,\n  imported = true,\n  listeners_stale = false"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO artists
 *   (id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check,
 *     import_years, imported)
 * SELECT a.id, a.name, a.listeners, a.genres, a.deezer, a.deezer_check, a.years, true
 * FROM jsonb_to_recordset(:artists!)
 *   AS a (id text, name text, listeners bigint, genres text[], deezer bigint, deezer_check text,
 *     years int[])
 * ON CONFLICT (id) DO UPDATE SET
 *   lastfm_name = excluded.lastfm_name,
 *   listeners = excluded.listeners,
 *   lastfm_genres = excluded.lastfm_genres,
 *   import_deezer_id = excluded.import_deezer_id,
 *   import_deezer_check = excluded.import_deezer_check,
 *   import_years = excluded.import_years,
 *   imported = true,
 *   listeners_stale = false
 * ```
 */
export const upsertImportedArtists = new PreparedQuery<IUpsertImportedArtistsParams,IUpsertImportedArtistsResult>(upsertImportedArtistsIR);


/** 'UnlistArtistsNotIn' parameters type */
export interface IUnlistArtistsNotInParams {
  ids: stringArray;
}

/** 'UnlistArtistsNotIn' return type */
export type IUnlistArtistsNotInResult = void;

/** 'UnlistArtistsNotIn' query type */
export interface IUnlistArtistsNotInQuery {
  params: IUnlistArtistsNotInParams;
  result: IUnlistArtistsNotInResult;
}

const unlistArtistsNotInIR: any = {"usedParamSet":{"ids":true},"params":[{"name":"ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":70,"b":74}]}],"statement":"UPDATE artists SET imported = false\nWHERE imported AND NOT (id = ANY (:ids!::text[]))"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE artists SET imported = false
 * WHERE imported AND NOT (id = ANY (:ids!::text[]))
 * ```
 */
export const unlistArtistsNotIn = new PreparedQuery<IUnlistArtistsNotInParams,IUnlistArtistsNotInResult>(unlistArtistsNotInIR);


/** 'ListArtistRows' parameters type */
export type IListArtistRowsParams = void;

/** 'ListArtistRows' return type */
export interface IListArtistRowsResult {
  added: boolean;
  decades: numberArray | null;
  deezer_id: number | null;
  genres: stringArray | null;
  id: string;
  import_deezer_check: string | null;
  import_deezer_id: number | null;
  import_years: numberArray;
  imported: boolean;
  lastfm_genres: stringArray;
  lastfm_name: string | null;
  listeners: number | null;
  name: string | null;
  removed: boolean;
  tier: number | null;
}

/** 'ListArtistRows' query type */
export interface IListArtistRowsQuery {
  params: IListArtistRowsParams;
  result: IListArtistRowsResult;
}

const listArtistRowsIR: any = {"usedParamSet":{},"params":[],"statement":"SELECT id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check, imported,\n  import_years, name, genres, decades, tier, deezer_id, added, removed\nFROM artists"};

/**
 * Query generated from SQL:
 * ```
 * SELECT id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check, imported,
 *   import_years, name, genres, decades, tier, deezer_id, added, removed
 * FROM artists
 * ```
 */
export const listArtistRows = new PreparedQuery<IListArtistRowsParams,IListArtistRowsResult>(listArtistRowsIR);


/** 'GetArtistRowForUpdate' parameters type */
export interface IGetArtistRowForUpdateParams {
  id: string;
}

/** 'GetArtistRowForUpdate' return type */
export interface IGetArtistRowForUpdateResult {
  added: boolean;
  decades: numberArray | null;
  deezer_id: number | null;
  genres: stringArray | null;
  id: string;
  import_deezer_check: string | null;
  import_deezer_id: number | null;
  import_years: numberArray;
  imported: boolean;
  lastfm_genres: stringArray;
  lastfm_name: string | null;
  listeners: number | null;
  name: string | null;
  removed: boolean;
  tier: number | null;
}

/** 'GetArtistRowForUpdate' query type */
export interface IGetArtistRowForUpdateQuery {
  params: IGetArtistRowForUpdateParams;
  result: IGetArtistRowForUpdateResult;
}

const getArtistRowForUpdateIR: any = {"usedParamSet":{"id":true},"params":[{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":194,"b":197}]}],"statement":"SELECT id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check, imported,\n  import_years, name, genres, decades, tier, deezer_id, added, removed\nFROM artists\nWHERE id = :id!\nFOR UPDATE"};

/**
 * Query generated from SQL:
 * ```
 * SELECT id, lastfm_name, listeners, lastfm_genres, import_deezer_id, import_deezer_check, imported,
 *   import_years, name, genres, decades, tier, deezer_id, added, removed
 * FROM artists
 * WHERE id = :id!
 * FOR UPDATE
 * ```
 */
export const getArtistRowForUpdate = new PreparedQuery<IGetArtistRowForUpdateParams,IGetArtistRowForUpdateResult>(getArtistRowForUpdateIR);


/** 'InsertArtist' parameters type */
export interface IInsertArtistParams {
  id: string;
  lastfm_name?: string | null | void;
  name?: string | null | void;
}

/** 'InsertArtist' return type */
export type IInsertArtistResult = void;

/** 'InsertArtist' query type */
export interface IInsertArtistQuery {
  params: IInsertArtistParams;
  result: IInsertArtistResult;
}

const insertArtistIR: any = {"usedParamSet":{"id":true,"lastfm_name":true,"name":true},"params":[{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":52,"b":55}]},{"name":"lastfm_name","required":false,"transform":{"type":"scalar"},"locs":[{"a":58,"b":69}]},{"name":"name","required":false,"transform":{"type":"scalar"},"locs":[{"a":72,"b":76}]}],"statement":"INSERT INTO artists (id, lastfm_name, name)\nVALUES (:id!, :lastfm_name, :name)\nON CONFLICT (id) DO NOTHING"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO artists (id, lastfm_name, name)
 * VALUES (:id!, :lastfm_name, :name)
 * ON CONFLICT (id) DO NOTHING
 * ```
 */
export const insertArtist = new PreparedQuery<IInsertArtistParams,IInsertArtistResult>(insertArtistIR);


/** 'UpdateArtistFields' parameters type */
export interface IUpdateArtistFieldsParams {
  added: boolean;
  decades?: numberArray | null | void;
  deezerId?: number | null | void;
  genres?: stringArray | null | void;
  id: string;
  name?: string | null | void;
  removed: boolean;
  tier?: number | null | void;
}

/** 'UpdateArtistFields' return type */
export type IUpdateArtistFieldsResult = void;

/** 'UpdateArtistFields' query type */
export interface IUpdateArtistFieldsQuery {
  params: IUpdateArtistFieldsParams;
  result: IUpdateArtistFieldsResult;
}

const updateArtistFieldsIR: any = {"usedParamSet":{"name":true,"genres":true,"decades":true,"tier":true,"deezerId":true,"added":true,"removed":true,"id":true},"params":[{"name":"name","required":false,"transform":{"type":"scalar"},"locs":[{"a":26,"b":30}]},{"name":"genres","required":false,"transform":{"type":"scalar"},"locs":[{"a":42,"b":48}]},{"name":"decades","required":false,"transform":{"type":"scalar"},"locs":[{"a":61,"b":68}]},{"name":"tier","required":false,"transform":{"type":"scalar"},"locs":[{"a":78,"b":82}]},{"name":"deezerId","required":false,"transform":{"type":"scalar"},"locs":[{"a":97,"b":105}]},{"name":"added","required":true,"transform":{"type":"scalar"},"locs":[{"a":116,"b":122}]},{"name":"removed","required":true,"transform":{"type":"scalar"},"locs":[{"a":137,"b":145}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":158,"b":161}]}],"statement":"UPDATE artists\nSET name = :name, genres = :genres, decades = :decades, tier = :tier, deezer_id = :deezerId, added = :added!,\n  removed = :removed!\nWHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE artists
 * SET name = :name, genres = :genres, decades = :decades, tier = :tier, deezer_id = :deezerId, added = :added!,
 *   removed = :removed!
 * WHERE id = :id!
 * ```
 */
export const updateArtistFields = new PreparedQuery<IUpdateArtistFieldsParams,IUpdateArtistFieldsResult>(updateArtistFieldsIR);


/** 'InsertArtistEdit' parameters type */
export interface IInsertArtistEditParams {
  artist_id: string;
  changes: Json;
  player_id?: string | null | void;
  suggestion_id?: string | null | void;
  undoes?: number | null | void;
}

/** 'InsertArtistEdit' return type */
export interface IInsertArtistEditResult {
  id: number;
}

/** 'InsertArtistEdit' query type */
export interface IInsertArtistEditQuery {
  params: IInsertArtistEditParams;
  result: IInsertArtistEditResult;
}

const insertArtistEditIR: any = {"usedParamSet":{"artist_id":true,"player_id":true,"suggestion_id":true,"undoes":true,"changes":true},"params":[{"name":"artist_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":88,"b":98}]},{"name":"player_id","required":false,"transform":{"type":"scalar"},"locs":[{"a":101,"b":110}]},{"name":"suggestion_id","required":false,"transform":{"type":"scalar"},"locs":[{"a":113,"b":126}]},{"name":"undoes","required":false,"transform":{"type":"scalar"},"locs":[{"a":129,"b":135}]},{"name":"changes","required":true,"transform":{"type":"scalar"},"locs":[{"a":138,"b":146}]}],"statement":"INSERT INTO artist_edits (artist_id, player_id, suggestion_id, undoes, changes)\nVALUES (:artist_id!, :player_id, :suggestion_id, :undoes, :changes!)\nRETURNING id"};

/**
 * Query generated from SQL:
 * ```
 * INSERT INTO artist_edits (artist_id, player_id, suggestion_id, undoes, changes)
 * VALUES (:artist_id!, :player_id, :suggestion_id, :undoes, :changes!)
 * RETURNING id
 * ```
 */
export const insertArtistEdit = new PreparedQuery<IInsertArtistEditParams,IInsertArtistEditResult>(insertArtistEditIR);


/** 'ActiveSuggestionEdits' parameters type */
export interface IActiveSuggestionEditsParams {
  suggestion_ids: stringArray;
}

/** 'ActiveSuggestionEdits' return type */
export interface IActiveSuggestionEditsResult {
  artist_id: string;
  changes: Json;
  id: number;
  suggestion_id: string;
}

/** 'ActiveSuggestionEdits' query type */
export interface IActiveSuggestionEditsQuery {
  params: IActiveSuggestionEditsParams;
  result: IActiveSuggestionEditsResult;
}

const activeSuggestionEditsIR: any = {"usedParamSet":{"suggestion_ids":true},"params":[{"name":"suggestion_ids","required":true,"transform":{"type":"scalar"},"locs":[{"a":329,"b":344}]}],"statement":"-- Each suggestion's edit that still stands: the latest that isn't an undo and hasn't been\n-- undone. A suggestion accepted, reopened and accepted again has one per acceptance.\nSELECT DISTINCT ON (e.suggestion_id) e.suggestion_id AS \"suggestion_id!\", e.id, e.artist_id, e.changes\nFROM artist_edits e\nWHERE e.suggestion_id = ANY (:suggestion_ids!::uuid[])\n  AND e.undoes IS NULL\n  AND NOT EXISTS (SELECT 1 FROM artist_edits u WHERE u.undoes = e.id)\nORDER BY e.suggestion_id, e.id DESC"};

/**
 * Query generated from SQL:
 * ```
 * -- Each suggestion's edit that still stands: the latest that isn't an undo and hasn't been
 * -- undone. A suggestion accepted, reopened and accepted again has one per acceptance.
 * SELECT DISTINCT ON (e.suggestion_id) e.suggestion_id AS "suggestion_id!", e.id, e.artist_id, e.changes
 * FROM artist_edits e
 * WHERE e.suggestion_id = ANY (:suggestion_ids!::uuid[])
 *   AND e.undoes IS NULL
 *   AND NOT EXISTS (SELECT 1 FROM artist_edits u WHERE u.undoes = e.id)
 * ORDER BY e.suggestion_id, e.id DESC
 * ```
 */
export const activeSuggestionEdits = new PreparedQuery<IActiveSuggestionEditsParams,IActiveSuggestionEditsResult>(activeSuggestionEditsIR);


/** 'ListArtistEdits' parameters type */
export interface IListArtistEditsParams {
  artist_id: string;
}

/** 'ListArtistEdits' return type */
export interface IListArtistEditsResult {
  changes: Json;
  created_at: Date;
  id: number;
  suggestion_id: string | null;
  undoes: number | null;
  undone: boolean;
  username: string | null;
}

/** 'ListArtistEdits' query type */
export interface IListArtistEditsQuery {
  params: IListArtistEditsParams;
  result: IListArtistEditsResult;
}

const listArtistEditsIR: any = {"usedParamSet":{"artist_id":true},"params":[{"name":"artist_id","required":true,"transform":{"type":"scalar"},"locs":[{"a":257,"b":267}]}],"statement":"SELECT e.id, e.created_at, e.suggestion_id, e.undoes, e.changes, a.username AS \"username?\",\n  EXISTS (SELECT 1 FROM artist_edits u WHERE u.undoes = e.id) AS \"undone!\"\nFROM artist_edits e\nLEFT JOIN accounts a ON a.player_id = e.player_id\nWHERE e.artist_id = :artist_id!\nORDER BY e.id DESC"};

/**
 * Query generated from SQL:
 * ```
 * SELECT e.id, e.created_at, e.suggestion_id, e.undoes, e.changes, a.username AS "username?",
 *   EXISTS (SELECT 1 FROM artist_edits u WHERE u.undoes = e.id) AS "undone!"
 * FROM artist_edits e
 * LEFT JOIN accounts a ON a.player_id = e.player_id
 * WHERE e.artist_id = :artist_id!
 * ORDER BY e.id DESC
 * ```
 */
export const listArtistEdits = new PreparedQuery<IListArtistEditsParams,IListArtistEditsResult>(listArtistEditsIR);


/** 'GetArtistDeezerIds' parameters type */
export interface IGetArtistDeezerIdsParams {
  id: string;
}

/** 'GetArtistDeezerIds' return type */
export interface IGetArtistDeezerIdsResult {
  deezer_id: number | null;
  import_deezer_id: number | null;
}

/** 'GetArtistDeezerIds' query type */
export interface IGetArtistDeezerIdsQuery {
  params: IGetArtistDeezerIdsParams;
  result: IGetArtistDeezerIdsResult;
}

const getArtistDeezerIdsIR: any = {"usedParamSet":{"id":true},"params":[{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":59,"b":62}]}],"statement":"SELECT deezer_id, import_deezer_id FROM artists WHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT deezer_id, import_deezer_id FROM artists WHERE id = :id!
 * ```
 */
export const getArtistDeezerIds = new PreparedQuery<IGetArtistDeezerIdsParams,IGetArtistDeezerIdsResult>(getArtistDeezerIdsIR);


/** 'SetLookedUpArtist' parameters type */
export interface ISetLookedUpArtistParams {
  deezer?: number | null | void;
  deezer_check?: string | null | void;
  genres: stringArray;
  id: string;
  listeners: number;
}

/** 'SetLookedUpArtist' return type */
export type ISetLookedUpArtistResult = void;

/** 'SetLookedUpArtist' query type */
export interface ISetLookedUpArtistQuery {
  params: ISetLookedUpArtistParams;
  result: ISetLookedUpArtistResult;
}

const setLookedUpArtistIR: any = {"usedParamSet":{"listeners":true,"genres":true,"deezer":true,"deezer_check":true,"id":true},"params":[{"name":"listeners","required":true,"transform":{"type":"scalar"},"locs":[{"a":31,"b":41}]},{"name":"genres","required":true,"transform":{"type":"scalar"},"locs":[{"a":60,"b":67}]},{"name":"deezer","required":false,"transform":{"type":"scalar"},"locs":[{"a":89,"b":95}]},{"name":"deezer_check","required":false,"transform":{"type":"scalar"},"locs":[{"a":122,"b":134}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":172,"b":175}]}],"statement":"UPDATE artists\nSET listeners = :listeners!, lastfm_genres = :genres!, import_deezer_id = :deezer,\n  import_deezer_check = :deezer_check, listeners_stale = false\nWHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE artists
 * SET listeners = :listeners!, lastfm_genres = :genres!, import_deezer_id = :deezer,
 *   import_deezer_check = :deezer_check, listeners_stale = false
 * WHERE id = :id!
 * ```
 */
export const setLookedUpArtist = new PreparedQuery<ISetLookedUpArtistParams,ISetLookedUpArtistResult>(setLookedUpArtistIR);


/** 'ListStaleListeners' parameters type */
export type IListStaleListenersParams = void;

/** 'ListStaleListeners' return type */
export interface IListStaleListenersResult {
  id: string;
  lastfm_name: string | null;
  name: string | null;
}

/** 'ListStaleListeners' query type */
export interface IListStaleListenersQuery {
  params: IListStaleListenersParams;
  result: IListStaleListenersResult;
}

const listStaleListenersIR: any = {"usedParamSet":{},"params":[],"statement":"-- Artists whose `listeners` still holds a plain listener count, from before popularity counted\n-- scrobbles too.\nSELECT id, lastfm_name, name FROM artists WHERE listeners_stale ORDER BY id"};

/**
 * Query generated from SQL:
 * ```
 * -- Artists whose `listeners` still holds a plain listener count, from before popularity counted
 * -- scrobbles too.
 * SELECT id, lastfm_name, name FROM artists WHERE listeners_stale ORDER BY id
 * ```
 */
export const listStaleListeners = new PreparedQuery<IListStaleListenersParams,IListStaleListenersResult>(listStaleListenersIR);


/** 'SetRescoredListeners' parameters type */
export interface ISetRescoredListenersParams {
  id: string;
  listeners: number;
}

/** 'SetRescoredListeners' return type */
export type ISetRescoredListenersResult = void;

/** 'SetRescoredListeners' query type */
export interface ISetRescoredListenersQuery {
  params: ISetRescoredListenersParams;
  result: ISetRescoredListenersResult;
}

const setRescoredListenersIR: any = {"usedParamSet":{"listeners":true,"id":true},"params":[{"name":"listeners","required":true,"transform":{"type":"scalar"},"locs":[{"a":109,"b":119}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":157,"b":160}]}],"statement":"-- Only while still marked: an import or a lookup since has the newer number.\nUPDATE artists SET listeners = :listeners!, listeners_stale = false\nWHERE id = :id! AND listeners_stale"};

/**
 * Query generated from SQL:
 * ```
 * -- Only while still marked: an import or a lookup since has the newer number.
 * UPDATE artists SET listeners = :listeners!, listeners_stale = false
 * WHERE id = :id! AND listeners_stale
 * ```
 */
export const setRescoredListeners = new PreparedQuery<ISetRescoredListenersParams,ISetRescoredListenersResult>(setRescoredListenersIR);


/** 'KeepStaleListeners' parameters type */
export interface IKeepStaleListenersParams {
  id: string;
}

/** 'KeepStaleListeners' return type */
export type IKeepStaleListenersResult = void;

/** 'KeepStaleListeners' query type */
export interface IKeepStaleListenersQuery {
  params: IKeepStaleListenersParams;
  result: IKeepStaleListenersResult;
}

const keepStaleListenersIR: any = {"usedParamSet":{"id":true},"params":[{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":137,"b":140}]}],"statement":"-- Last.fm doesn't know them under that name: stop asking, and keep what they had.\nUPDATE artists SET listeners_stale = false WHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * -- Last.fm doesn't know them under that name: stop asking, and keep what they had.
 * UPDATE artists SET listeners_stale = false WHERE id = :id!
 * ```
 */
export const keepStaleListeners = new PreparedQuery<IKeepStaleListenersParams,IKeepStaleListenersResult>(keepStaleListenersIR);


/** 'GetArtistSuggestion' parameters type */
export interface IGetArtistSuggestionParams {
  id: string;
}

/** 'GetArtistSuggestion' return type */
export interface IGetArtistSuggestionResult {
  artist_name: string | null;
  kind: string;
  status: string;
}

/** 'GetArtistSuggestion' query type */
export interface IGetArtistSuggestionQuery {
  params: IGetArtistSuggestionParams;
  result: IGetArtistSuggestionResult;
}

const getArtistSuggestionIR: any = {"usedParamSet":{"id":true},"params":[{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":68,"b":71}]}],"statement":"SELECT kind, artist_name, status FROM artist_suggestions WHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * SELECT kind, artist_name, status FROM artist_suggestions WHERE id = :id!
 * ```
 */
export const getArtistSuggestion = new PreparedQuery<IGetArtistSuggestionParams,IGetArtistSuggestionResult>(getArtistSuggestionIR);


/** 'SetArtistYears' parameters type */
export interface ISetArtistYearsParams {
  id: string;
  years: numberArray;
}

/** 'SetArtistYears' return type */
export type ISetArtistYearsResult = void;

/** 'SetArtistYears' query type */
export interface ISetArtistYearsQuery {
  params: ISetArtistYearsParams;
  result: ISetArtistYearsResult;
}

const setArtistYearsIR: any = {"usedParamSet":{"years":true,"id":true},"params":[{"name":"years","required":true,"transform":{"type":"scalar"},"locs":[{"a":34,"b":40}]},{"name":"id","required":true,"transform":{"type":"scalar"},"locs":[{"a":53,"b":56}]}],"statement":"UPDATE artists SET import_years = :years! WHERE id = :id!"};

/**
 * Query generated from SQL:
 * ```
 * UPDATE artists SET import_years = :years! WHERE id = :id!
 * ```
 */
export const setArtistYears = new PreparedQuery<ISetArtistYearsParams,ISetArtistYearsResult>(setArtistYearsIR);


/** 'ListAddedArtistsWithoutYears' parameters type */
export type IListAddedArtistsWithoutYearsParams = void;

/** 'ListAddedArtistsWithoutYears' return type */
export interface IListAddedArtistsWithoutYearsResult {
  id: string;
}

/** 'ListAddedArtistsWithoutYears' query type */
export interface IListAddedArtistsWithoutYearsQuery {
  params: IListAddedArtistsWithoutYearsParams;
  result: IListAddedArtistsWithoutYearsResult;
}

const listAddedArtistsWithoutYearsIR: any = {"usedParamSet":{},"params":[],"statement":"SELECT id FROM artists\nWHERE added AND NOT removed AND NOT imported AND import_years = '{}'\n  AND coalesce(deezer_id, import_deezer_id) IS NOT NULL\nORDER BY id"};

/**
 * Query generated from SQL:
 * ```
 * SELECT id FROM artists
 * WHERE added AND NOT removed AND NOT imported AND import_years = '{}'
 *   AND coalesce(deezer_id, import_deezer_id) IS NOT NULL
 * ORDER BY id
 * ```
 */
export const listAddedArtistsWithoutYears = new PreparedQuery<IListAddedArtistsWithoutYearsParams,IListAddedArtistsWithoutYearsResult>(listAddedArtistsWithoutYearsIR);


