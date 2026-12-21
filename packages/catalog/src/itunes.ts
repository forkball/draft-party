import { z } from "zod";
import { getJson, isChristmasSong, matchKey, type Fetch, type RequestOptions } from "./deezer.ts";

/**
 * Apple's iTunes Search API, the other source of samples (the API's `SAMPLE_SOURCE`). It needs
 * no key, and its preview links don't expire. Apple allows about 20 requests a minute from
 * each IP address and turns away more with a 403.
 */
export const ITUNES_URL = "https://itunes.apple.com";

/** The store whose catalog and links are used. */
const COUNTRY = "US";

const ArtistSearchSchema = z.object({
  results: z.array(z.object({ artistId: z.number(), artistName: z.string() })),
});

const SongsSchema = z.object({
  results: z.array(
    z.object({
      wrapperType: z.string(),
      artistId: z.number().optional(),
      trackName: z.string().optional(),
      collectionName: z.string().optional(),
      trackViewUrl: z.string().optional(),
      previewUrl: z.string().optional(),
    }),
  ),
});

export interface ITunesTrack {
  title: string;
  /** The 30-second preview, an AAC file. */
  previewUrl: string;
  /** The track on Apple Music. */
  trackUrl: string;
}

function url(path: string, query: Record<string, string>): string {
  return `${ITUNES_URL}${path}?${new URLSearchParams({ ...query, country: COUNTRY }).toString()}`;
}

/**
 * The artist's iTunes ID: the first artist the search finds with exactly the name. Apple's
 * order puts the best-known first, which picked the right artist for every name shared by
 * several in a test on the catalog. Null when none has the name.
 */
export async function findITunesArtist(
  fetchFn: Fetch,
  name: string,
  options?: RequestOptions,
): Promise<number | null> {
  const body = await getJson(
    fetchFn,
    url("/search", { term: name, entity: "musicArtist", limit: "25" }),
    options,
  );
  const key = matchKey(name);
  const found = ArtistSearchSchema.parse(body).results.find((a) => matchKey(a.artistName) === key);
  return found?.artistId ?? null;
}

/**
 * Their top songs with a preview, most popular first, as iTunes orders them: their own, not
 * those they're only featured on, without Christmas songs, and each title once, since iTunes
 * lists a song again for each album it's on.
 */
export async function topITunesTracks(
  fetchFn: Fetch,
  artistId: number,
  limit: number,
  options?: RequestOptions,
): Promise<ITunesTrack[]> {
  const body = await getJson(
    fetchFn,
    url("/lookup", { id: String(artistId), entity: "song", limit: "50" }),
    options,
  );
  const seen = new Set<string>();
  const tracks: ITunesTrack[] = [];
  for (const song of SongsSchema.parse(body).results) {
    const { trackName, previewUrl, trackViewUrl } = song;
    if (song.wrapperType !== "track" || song.artistId !== artistId) continue;
    if (!trackName || !previewUrl || !trackViewUrl) continue;
    if (isChristmasSong(trackName, song.collectionName)) continue;
    const key = matchKey(trackName);
    if (seen.has(key)) continue;
    seen.add(key);
    tracks.push({ title: trackName, previewUrl, trackUrl: trackViewUrl });
    if (tracks.length === limit) break;
  }
  return tracks;
}
