import { z } from "zod";
import type { Artist } from "./schema.ts";
import {
  deezer,
  getJson,
  isChristmasSong,
  LookupError,
  matchKey,
  MUSICBRAINZ_URL,
  type Fetch,
} from "./deezer.ts";

/**
 * When an artist's best-known songs came out: the years of their top tracks on Deezer, for
 * drafting by decade. Only the catalog scripts use this.
 *
 * Deezer dates a track by the release it's on, which for older artists is usually a remaster
 * or a compilation: The Smiths' hits come back as 2008. And a top track can be a later version
 * of the song, such as a new recording with a featured artist. So MusicBrainz is searched for
 * the song itself, by its name without version notes or featured artists, on the artist's own
 * original releases: official albums, singles and EPs credited to them or to a band they were
 * in, which MusicBrainz tells apart from compilations, live albums and remixes. The earliest of
 * those wins. The artist is found by their MusicBrainz ID rather than their name, and a
 * release's own date counts rather than a recording's "first release", which one misdated
 * bootleg can set. When the search finds nothing, the track's ISRC is looked up instead.
 *
 * A reissue's date never counts: a remaster, a live recording, a remix, a re-recording, or a
 * deluxe, expanded or anniversary edition. When the title says it's one, Deezer's date is
 * skipped, and years from the reissue's on (2015 in "Remastered 2015") are dropped.
 *
 * MusicBrainz now and then has a recording dated before the artist existed, which would win.
 * So years before the artist's career began are dropped.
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
      album: z.object({ title: z.string() }).optional(),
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
const ArtistSearchSchema = z.object({
  artists: z.array(
    z.object({
      id: z.string(),
      score: z.number(),
      name: z.string(),
      type: z.string().nullish(),
      "life-span": z.object({ begin: z.string().nullish() }).optional(),
    }),
  ),
});
const ArtistRelationsSchema = z.object({
  relations: z
    .array(
      z.object({
        type: z.string(),
        direction: z.string(),
        artist: z.object({ id: z.string() }).optional(),
      }),
    )
    .default([]),
});
const RecordingSearchSchema = z.object({
  // How many recordings match in all, of which a page holds at most `SEARCH_LIMIT`.
  count: z.number().optional(),
  recordings: z.array(
    z.object({
      title: z.string(),
      // The releases the recording is on.
      releases: z
        .array(
          z.object({
            status: z.string().nullish(),
            date: z.string().nullish(),
            "artist-credit": z
              .array(z.object({ artist: z.object({ id: z.string() }) }))
              .default([]),
            "release-group": z
              .object({
                id: z.string().optional(),
                "primary-type": z.string().nullish(),
                "secondary-types": z.array(z.string()).default([]),
              })
              .optional(),
          }),
        )
        .default([]),
    }),
  ),
});

/** The kinds of release a song first comes out on. */
const ORIGINAL_TYPES = new Set(["Album", "Single", "EP"]);
/**
 * The only secondary type an original release can have. A soundtrack credited to the artist is
 * theirs, as "Saturday Night Fever" and "Purple Rain" are, while one credited to various
 * artists is left out by its credit. Any other, such as a compilation, a live album or a
 * remix album, is never the original.
 */
const ORIGINAL_SECONDARY_TYPES = new Set(["Soundtrack"]);

/** MusicBrainz's search score (0–100) below which an artist isn't the one asked for. */
const MIN_SCORE = 90;
/** The most recordings MusicBrainz returns for a search. */
const SEARCH_LIMIT = 100;
/**
 * A popular song is on many original releases, and one of them dated wrong would win as the
 * earliest: a Hong Kong EP dated 1964 has "Paint It, Black", from 1966. So when a song is on at
 * least this many, the earliest is dropped when it's the only one from its year and the next
 * is `LONE_GAP` years or more later. A real first release rarely stands alone: it comes out in
 * several countries, or the album follows. Releases are counted by release group, each at its
 * earliest, since an album's reissues share the original's group: "Pink Moon" came out once,
 * in 1972, and on CD in 1990 and many times since, which would make the 1972 one look lone.
 */
const LONE_FROM = 5;
const LONE_GAP = 2;

/** The dates without a lone early one, as `LONE_FROM` describes. */
export function withoutLoneEarliest(dates: readonly string[]): string[] {
  if (dates.length < LONE_FROM) return [...dates];
  const years = dates.map(yearOf).sort((a, b) => a - b);
  const [first, next] = years;
  return next! - first! >= LONE_GAP ? dates.filter((date) => yearOf(date) !== first) : [...dates];
}

/**
 * A song with more recordings on the artist's releases than a search returns is searched again
 * for recordings out before the earliest found. Each search finds an earlier year, so this
 * caps them in case MusicBrainz's dates keep going back.
 */
const EARLIER_SEARCHES = 4;
/**
 * MusicBrainz gives a person's birth date as the start of their life-span, so their career is
 * taken to start this many years later.
 */
const CAREER_AGE = 10;

/**
 * The parts of a title after the song's name, where Deezer says what version it is: "Hey Jude
 * (Remastered 2015)", "Dreams - 2004 Remaster", "Song [Live]".
 */
const VERSION_PART = /(?<=\S)\s*(?:\([^)]*\)|\[[^\]]*\]|\s-\s.*$)/g;
/** A featured artist after the song's name: "No Diggity feat. Dr. Dre". */
const FEATURING = /\s+(?:feat\.?|ft\.|featuring)\s.*$/i;

/**
 * A song's own name: its title without version notes or featured artists, so every version of
 * a song has the same one. "Smalltown Boy (feat. Perfume Genius)" is "Smalltown Boy".
 */
export function songName(title: string): string {
  const name = title.replace(VERSION_PART, "").replace(FEATURING, "").trim();
  return name || title;
}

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

/** The year of a date like `1986-06-16`, or 0 when it has none. */
const yearOf = (date: string | undefined) => Number(/^(\d{4})/.exec(date ?? "")?.[1] ?? 0);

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

/** A search term MusicBrainz reads as an exact phrase. */
const quote = (text: string) => `"${text.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;

export interface MusicBrainzArtist {
  /**
   * The MusicBrainz IDs of the artists with the name, usually one, and of the bands they were
   * members of: Jimi Hendrix's hits are credited to the Jimi Hendrix Experience, and Paul
   * McCartney's "Let 'Em In" to Wings.
   */
  ids: string[];
  /**
   * The first year the artist could have released anything: when MusicBrainz says a group
   * formed, or a person turned `CAREER_AGE`. Null when MusicBrainz doesn't say.
   */
  start: number | null;
}

/**
 * The artist on MusicBrainz. When several artists have the name, all of them, and the
 * earliest start, so a namesake can't drop real years: their songs rarely share a name. Each
 * one's bands take a request more, to look up their relations.
 */
export async function findArtist(musicbrainz: Fetch, artist: string): Promise<MusicBrainzArtist> {
  const query = new URLSearchParams({ query: `artist:${quote(artist)}`, limit: "10", fmt: "json" });
  const found = ArtistSearchSchema.parse(
    await getJson(musicbrainz, `${MUSICBRAINZ_URL}/artist?${query}`),
  );
  const named = found.artists.filter(
    (a) => a.score >= MIN_SCORE && matchKey(a.name) === matchKey(artist),
  );
  const starts = named.flatMap((a) => {
    const begin = earliestYear([a["life-span"]?.begin ?? undefined]);
    if (begin === null) return [];
    return [a.type === "Person" ? begin + CAREER_AGE : begin];
  });
  const bands: string[] = [];
  for (const { id } of named) {
    const found = ArtistRelationsSchema.parse(
      await getJson(musicbrainz, `${MUSICBRAINZ_URL}/artist/${id}?inc=artist-rels&fmt=json`),
    );
    // Forward from a person to a band; backward would be a band's members.
    for (const r of found.relations) {
      if (r.type === "member of band" && r.direction === "forward" && r.artist) {
        bands.push(r.artist.id);
      }
    }
  }
  return {
    ids: [...new Set([...named.map((a) => a.id), ...bands])],
    start: starts.length > 0 ? Math.min(...starts) : null,
  };
}

/**
 * When the song first came out on one of the artist's original releases, by MusicBrainz:
 * the dates of those releases. Years before the artist's start don't count when searching
 * for earlier recordings.
 */
async function songReleaseDates(
  musicbrainz: Fetch,
  title: string,
  { ids, start }: MusicBrainzArtist,
): Promise<string[]> {
  if (ids.length === 0) return [];
  const song = songName(title);
  const by = ids.map((id) => `arid:${id}`).join(" OR ");
  const search = async (before?: number) => {
    // A date is a string to MusicBrainz, so "1971-11-08" is before "1972" and after "1971".
    // A recording's first release is its earliest, so one out before a year has its first
    // release before it too.
    const released =
      before === undefined
        ? ""
        : ` AND firstreleasedate:${start === null ? "{*" : `[${start}`} TO ${before}}`;
    const query = new URLSearchParams({
      query:
        `recording:${quote(song)} AND (${by}) AND status:official` +
        ` AND (primarytype:album OR primarytype:single OR primarytype:ep)${released}`,
      limit: String(SEARCH_LIMIT),
      fmt: "json",
    });
    const found = RecordingSearchSchema.parse(
      await getJson(musicbrainz, `${MUSICBRAINZ_URL}/recording?${query}`),
    );
    // The query only says a recording is on some such release, so each release is checked.
    const releases = found.recordings
      .filter((r) => matchKey(songName(r.title)) === matchKey(song))
      .flatMap((r) => r.releases)
      .flatMap((release) => {
        const group = release["release-group"];
        const original =
          release.status === "Official" &&
          ORIGINAL_TYPES.has(group?.["primary-type"] ?? "") &&
          group?.["secondary-types"].every((t) => ORIGINAL_SECONDARY_TYPES.has(t)) === true &&
          release["artist-credit"].some((c) => ids.includes(c.artist.id));
        return original && release.date ? [{ group: group?.id, date: release.date }] : [];
      });
    return { releases, all: (found.count ?? 0) <= found.recordings.length };
  };
  let found = await search();
  const releases = [...found.releases];
  for (let i = 0; i < EARLIER_SEARCHES && !found.all; i++) {
    const earliest = earliestYear(
      releases.map((r) => r.date).filter((date) => start === null || yearOf(date) >= start),
    );
    if (earliest === null) break;
    found = await search(earliest);
    if (found.releases.length === 0) break;
    releases.push(...found.releases);
  }
  const groups = new Map<string, string>();
  releases.forEach(({ group, date }, i) => {
    if (yearOf(date) < Math.max(start ?? FIRST_YEAR, FIRST_YEAR)) return;
    const key = group ?? `release ${i}`;
    const earliest = groups.get(key);
    if (earliest === undefined || date < earliest) groups.set(key, date);
  });
  return withoutLoneEarliest([...groups.values()]);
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
  // Christmas songs top the charts every December, and samples skip them too.
  const own = top.data
    .filter((t) => t.artist?.id === deezerId && !isChristmasSong(t.title, t.album?.title))
    .slice(0, TOP_TRACKS);
  const name = own.find((t) => t.artist?.name)?.artist?.name;
  const artist = name ? await findArtist(musicbrainz, name) : { ids: [], start: null };
  const { start } = artist;
  const tracks: TopTrack[] = [];
  for (const { id, title } of own) {
    const track = await deezer(fetchFn, `/track/${id}`, TrackSchema);
    const reissue = reissueOf(title);
    const dates = reissue ? [] : [track?.release_date];
    const songDates = await songReleaseDates(musicbrainz, title, artist);
    dates.push(...songDates);
    // The ISRC finds this recording when the search can't find the song, as for a title
    // spelled differently on MusicBrainz.
    if (songDates.length === 0 && track?.isrc) {
      dates.push(...(await firstReleaseDates(musicbrainz, track.isrc)));
    }
    const year = earliestYear(dates.filter((date) => start === null || yearOf(date) >= start));
    const fromReissue = reissue?.year != null && year !== null && year >= reissue.year;
    tracks.push({ title, year: fromReissue ? null : year });
  }
  return tracks;
}

/** The decades `years` fall in, as their first year (1980 for the 1980s), earliest first. */
export function decadesOf(years: readonly number[]): number[] {
  return [...new Set(years.map((year) => year - (year % 10)))].sort((a, b) => a - b);
}

/** Which artists the years backfill looks up, beyond those with no years yet. */
export interface BackfillTargets {
  /** Everyone. */
  all?: boolean;
  /** These artists, by id. */
  ids?: readonly string[];
  /** Artists with a year before this one, as a fix to the lookup can make earlier. */
  before?: number;
}

/**
 * The indexes of the artists the years backfill looks up: those with a Deezer ID that are
 * named or have a year before `before`, or with neither given, everyone with `all` or else
 * those with no years. Throws on an id the catalog doesn't have, or one without a Deezer ID.
 */
export function backfillTargets(
  artists: readonly Artist[],
  { all = false, ids = [], before }: BackfillTargets = {},
): number[] {
  const known = new Map(artists.map((a) => [a.id, a]));
  const unknown = ids.filter((id) => known.get(id)?.deezer === undefined);
  if (unknown.length > 0) {
    throw new Error(`Not in the catalog with a Deezer ID: ${unknown.join(", ")}`);
  }
  const named = new Set(ids);
  const targeted = ids.length > 0 || before !== undefined;
  return artists.flatMap((a, i) => {
    if (a.deezer === undefined) return [];
    const wanted = targeted
      ? named.has(a.id) || (before !== undefined && (a.years ?? []).some((y) => y < before))
      : all || a.years === undefined;
    return wanted ? [i] : [];
  });
}
