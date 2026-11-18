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


