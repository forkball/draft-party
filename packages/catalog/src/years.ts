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
 * A reissue's date never counts: a remaster, a live recording, a remix, a re-recording, or a
 * deluxe, expanded or anniversary edition. When the title says it's one, the ISRC is often the reissue's own, so
 * Deezer's date is skipped, MusicBrainz is also searched for the original song by title and
 * artist, and years from the reissue's on (2015 in "Remastered 2015") are dropped.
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

/**
 * The parts of a title after the song's name, where Deezer says what version it is: "Hey Jude
 * (Remastered 2015)", "Dreams - 2004 Remaster", "Song [Live]".
 */
const VERSION_PART = /\s*(?:\([^)]*\)|\[[^\]]*\]|\s-\s.*$)/g;
/**
 * Words in a version part that make it a reissue. Only looked for there, since they're common
 * in song names too: "Live Forever", "Live and Let Die".
 */
const REISSUE =
  /\b(?:remaster\w*|live|remix\w*|mix|re-?record\w*|deluxe|expanded|anniversary|reissue\w*)\b/i;

export interface Reissue {
  /** The song's title without the reissue's part. */
  title: string;
  /** When the reissue came out or was recorded, if the title says. */
  year: number | null;
}

/** What a title says about a reissue, or null when it isn't one. */
export function reissueOf(title: string): Reissue | null {
  const parts = [...title.matchAll(VERSION_PART)]
    .map((m) => m[0])
    .filter((part) => REISSUE.test(part));
  if (parts.length === 0) return null;
  const years = parts.flatMap((part) =>
    [...part.matchAll(/\b(?:19|20)\d\d\b/g)].map((m) => Number(m[0])),
  );
  const song = parts.reduce((rest, part) => rest.replace(part, ""), title).trim();
  return { title: song || title, year: years.length > 0 ? Math.min(...years) : null };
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
    const reissue = reissueOf(title);
    const dates = reissue ? [] : [track?.release_date];
    if (track?.isrc) dates.push(...(await firstReleaseDates(musicbrainz, track.isrc)));
    if (reissue && artist?.name) {
      dates.push(...(await songReleaseDates(musicbrainz, reissue.title, artist.name)));
    }
    const year = earliestYear(dates);
    const fromReissue = reissue?.year != null && year !== null && year >= reissue.year;
    tracks.push({ title, year: fromReissue ? null : year });
  }
  return tracks;
}

/** The decades `years` fall in, as their first year (1980 for the 1980s), earliest first. */
export function decadesOf(years: readonly number[]): number[] {
  return [...new Set(years.map((year) => year - (year % 10)))].sort((a, b) => a - b);
}
