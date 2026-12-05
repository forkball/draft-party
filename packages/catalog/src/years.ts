import { z } from "zod";
import { deezer, getJson, LookupError, MUSICBRAINZ_URL, type Fetch } from "./deezer.ts";

/**
 * When an artist's best-known songs came out: the years of their top tracks on Deezer, for
 * drafting by decade. Only the catalog scripts use this.
 *
 * Deezer dates a track by the release it's on, which for older artists is usually a remaster
 * or a compilation: The Smiths' hits come back as 2008. So each track's ISRC is looked up on
 * MusicBrainz too, whose recordings know when they first came out, and the earlier year wins.
 */

/** How many top tracks count: as many as a sample plays. */
export const TOP_TRACKS = 5;
/**
 * Deezer's top tracks include the ones the artist is only featured on, which are skipped, so
 * more are asked for than are kept.
 */
const CANDIDATES = 25;

/** Before any recorded music worth drafting, so a placeholder date rather than a real one. */
const FIRST_YEAR = 1900;

const TopSchema = z.object({
  data: z.array(
    z.object({
      id: z.number(),
      title: z.string(),
      // The track's main artist, not those featured on it.
      artist: z.object({ id: z.number() }).optional(),
    }),
  ),
});
const TrackSchema = z.object({
  release_date: z.string().optional(),
  isrc: z.string().optional(),
});
const IsrcSchema = z.object({
  recordings: z.array(z.object({ "first-release-date": z.string().optional() })).default([]),
});

export interface TopTrack {
  title: string;
  /** When it first came out, or null when neither service has a date. */
  year: number | null;
}

/**
 * The earliest real year among dates like `1986-06-16` or `1986`. Deezer writes `0000-00-00`
 * for a date it doesn't know.
 */
export function earliestYear(dates: readonly (string | undefined)[]): number | null {
  const years = dates.flatMap((date) => {
    const year = Number(/^(\d{4})/.exec(date ?? "")?.[1]);
    return year >= FIRST_YEAR ? [year] : [];
  });
  return years.length > 0 ? Math.min(...years) : null;
}

/** When MusicBrainz says recordings with this ISRC first came out. */
async function firstReleaseDates(musicbrainz: Fetch, isrc: string): Promise<string[]> {
  try {
    const found = IsrcSchema.parse(
      await getJson(musicbrainz, `${MUSICBRAINZ_URL}/isrc/${encodeURIComponent(isrc)}?fmt=json`),
    );
    return found.recordings.flatMap((r) => r["first-release-date"] ?? []);
  } catch (error) {
    // No recording has the ISRC.
    if (error instanceof LookupError && error.status === 404) return [];
    throw error;
  }
}

/**
 * The artist's top tracks on Deezer, their own and not those they're featured on, most played
 * first, with the year each first came out. Null when Deezer has no page for the ID.
 * `musicbrainz` is called for MusicBrainz requests, which the caller must space a second
 * apart, and `fetchFn` for Deezer's.
 */
export async function topTrackYears(
  deezerId: number,
  { fetchFn = fetch, musicbrainz = fetchFn }: { fetchFn?: Fetch; musicbrainz?: Fetch } = {},
): Promise<TopTrack[] | null> {
  const top = await deezer(fetchFn, `/artist/${deezerId}/top?limit=${CANDIDATES}`, TopSchema);
  if (!top) return null;
  const own = top.data.filter((t) => t.artist?.id === deezerId).slice(0, TOP_TRACKS);
  const tracks: TopTrack[] = [];
  for (const { id, title } of own) {
    const track = await deezer(fetchFn, `/track/${id}`, TrackSchema);
    const dates = [track?.release_date];
    if (track?.isrc) dates.push(...(await firstReleaseDates(musicbrainz, track.isrc)));
    tracks.push({ title, year: earliestYear(dates) });
  }
  return tracks;
}

/** The decades `years` fall in, as their first year (1980 for the 1980s), earliest first. */
export function decadesOf(years: readonly number[]): number[] {
  return [...new Set(years.map((year) => year - (year % 10)))].sort((a, b) => a - b);
}
