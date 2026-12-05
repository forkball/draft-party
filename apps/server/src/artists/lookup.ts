import type { Genre } from "@draft/catalog";
import { checkOf, matchDeezer } from "@draft/catalog/deezer";
import type { DeezerCheck } from "@draft/catalog/deezer-links";
import { fetchListeners, fetchTopTags, genresFromTags } from "@draft/catalog/lastfm";
import { spaced } from "./musicbrainz.ts";

/**
 * What Last.fm and Deezer say about an artist an admin adds, the same as the import would: their
 * listeners, so their tier comes from popularity like everyone else's, their genres, and their
 * page on Deezer for samples.
 */
export interface ArtistLookup {
  listeners: number;
  genres: Genre[];
  deezer: number | null;
  deezerCheck: DeezerCheck | null;
}

/**
 * Looks an artist up by name. Null when Last.fm doesn't know them, or can't be asked: a lookup
 * that fails goes to `onError`, for the logs, and the artist is added as if Last.fm didn't know
 * them.
 */
export type LookUpArtist = (
  name: string,
  onError?: (error: unknown) => void,
) => Promise<ArtistLookup | null>;

/** Nobody is looked up: without a Last.fm key, and in tests that don't need it. */
export const noLookup: LookUpArtist = async () => null;

export function createArtistLookup({
  apiKey,
  fetchFn = fetch,
  musicbrainz = spaced(fetchFn),
}: {
  /** Without one, nobody is looked up. */
  apiKey: string | undefined;
  fetchFn?: typeof fetch;
  /** For MusicBrainz, which Deezer matching asks when it's unsure: spaced under its limit. */
  musicbrainz?: typeof fetch;
}): LookUpArtist {
  if (!apiKey) return noLookup;
  return async (name, onError = () => {}) => {
    let listeners: number;
    let genres: Genre[];
    try {
      listeners = await fetchListeners(apiKey, name, fetchFn);
      if (!(listeners > 0)) return null;
      genres = genresFromTags(await fetchTopTags(apiKey, name, fetchFn)).genres;
    } catch (error) {
      onError(error);
      return null;
    }
    // Without a Deezer page they're still worth adding: an admin can set one.
    try {
      const match = await matchDeezer(name, { fetchFn, musicbrainz });
      return { listeners, genres, deezer: match.id, deezerCheck: checkOf(match) };
    } catch (error) {
      onError(error);
      return { listeners, genres, deezer: null, deezerCheck: null };
    }
  };
}
