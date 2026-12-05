import { z } from "zod";
import { deezer, getJson, LookupError, matchKey, MUSICBRAINZ_URL, type Fetch } from "./deezer.ts";

/**
 * When an artist's best-known songs came out: the years of their top tracks on Deezer, for
 * drafting by decade. Only the catalog scripts use this.
 *
 * Deezer dates a track by the release it's on, which for older artists is usually a remaster
 * or a compilation: The Smiths' hits come back as 2008. So each track's ISRC is looked up on
 * MusicBrainz too, whose recordings know when they first came out, and the earlier year wins.
 *
 * A remaster's date never counts. When the title says it's one, the ISRC is often the
 * remaster's own, so Deezer's date is skipped, MusicBrainz is also searched for the original
 * song by title and artist, and years from the remaster's on (2015 in "Remastered 2015") are
 * dropped.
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
      artist: z.object({ id: z.number(), name: z.string().optional() }).optional(),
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
const RecordingSearchSchema = z.object({
  recordings: z.array(
    z.object({
      score: z.number(),
      title: z.string(),
      "first-release-date": z.string().optional(),
      "artist-credit": z.array(z.object({ name: z.string() })).default([]),
    }),
  ),
});

/** MusicBrainz's search score (0–100) below which a recording isn't the song asked for. */
const MIN_SCORE = 90;
/** A song can have a hundred recordings (live, covers, compilations): enough to find the first. */
const SEARCH_LIMIT = 100;

/** Deezer marks remasters in the title: "Hey Jude (Remastered 2015)", "Dreams - 2004 Remaster". */
const REMASTER = /remaster/i;
const REMASTER_PART = /\s*(?:\([^)]*remaster[^)]*\)|\[[^\]]*remaster[^\]]*\]|\s-\s.*remaster.*$)/gi;

export interface Remaster {
  /** The song's title without the remaster's part. */
  title: string;
  /** When the remaster came out, if the title says. */
  year: number | null;
}

/** What a title says about a remaster, or null when it isn't one. */
export function remasterOf(title: string): Remaster | null {
  if (!REMASTER.test(title)) return null;
  const parts = title.match(REMASTER_PART) ?? [];
  const year = parts.flatMap((part) =>
    [...part.matchAll(/\b(19|20)\d\d\b/g)].map((m) => Number(m[0])),
  );
  return {
    title: title.replace(REMASTER_PART, "").trim() || title,
    year: year.length > 0 ? Math.min(...year) : null,
  };
}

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

/** When MusicBrainz says recordings of the song by the artist first came out. */
async function songReleaseDates(
  musicbrainz: Fetch,
  title: string,
  artist: string,
): Promise<string[]> {
  const quote = (text: string) => `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
  const query = new URLSearchParams({
    query: `recording:${quote(title)} AND artist:${quote(artist)}`,
    limit: String(SEARCH_LIMIT),
    fmt: "json",
  });
  const found = RecordingSearchSchema.parse(
    await getJson(musicbrainz, `${MUSICBRAINZ_URL}/recording?${query}`),
  );
  return found.recordings.flatMap((r) =>
    r.score >= MIN_SCORE &&
    matchKey(r.title) === matchKey(title) &&
    r["artist-credit"].some((c) => matchKey(c.name) === matchKey(artist))
      ? (r["first-release-date"] ?? [])
      : [],
  );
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
  for (const { id, title, artist } of own) {
    const track = await deezer(fetchFn, `/track/${id}`, TrackSchema);
    const remaster = remasterOf(title);
    const dates = remaster ? [] : [track?.release_date];
    if (track?.isrc) dates.push(...(await firstReleaseDates(musicbrainz, track.isrc)));
    if (remaster && artist?.name) {
      dates.push(...(await songReleaseDates(musicbrainz, remaster.title, artist.name)));
    }
    const year = earliestYear(dates);
    const fromRemaster = remaster?.year != null && year !== null && year >= remaster.year;
    tracks.push({ title, year: fromRemaster ? null : year });
  }
  return tracks;
}

/** The decades `years` fall in, as their first year (1980 for the 1980s), earliest first. */
export function decadesOf(years: readonly number[]): number[] {
  return [...new Set(years.map((year) => year - (year % 10)))].sort((a, b) => a - b);
}
