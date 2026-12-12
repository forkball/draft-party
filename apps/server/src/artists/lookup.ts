import { checkOf, matchDeezer } from "@draft/catalog/deezer";
import type { DeezerCheck, Genre } from "@draft/festival";
import { fetchStats, fetchTopTags, popularityOf } from "@draft/catalog/lastfm";
import { genresFromTags } from "@draft/catalog/tag-genres";
import { MUSICBRAINZ_GAP_MS, spaced } from "@draft/catalog/spaced";

/**
 * What Last.fm and Deezer say about an artist an admin adds, the same as the import would: their
 * popularity, so their tier comes from it like everyone else's, their genres, and their page on
 * Deezer for samples.
 */
export interface ArtistLookup {
  /** `popularityOf` their Last.fm stats, in the `listeners` column like the import's. */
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
  musicbrainz = spaced(MUSICBRAINZ_GAP_MS, { fetchFn }),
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
      listeners = popularityOf(await fetchStats(apiKey, name, fetchFn));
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

/** An artist's popularity by name, from Last.fm's stats: 0 when Last.fm doesn't know them. */
export type LookUpPopularity = (name: string) => Promise<number>;

/** Null without a Last.fm key: nobody can be looked up. */
export function createPopularityLookup({
  apiKey,
  fetchFn = fetch,
}: {
  apiKey: string | undefined;
  fetchFn?: typeof fetch;
}): LookUpPopularity | null {
  if (!apiKey) return null;
  return async (name) => popularityOf(await fetchStats(apiKey, name, fetchFn));
}
