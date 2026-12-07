import { z } from "zod";

/**
 * Last.fm's API: charts, users' libraries, and artists' listener counts and tags. Only the
 * import and admins' additions use it: the game itself never calls Last.fm.
 */

const API_URL = "https://ws.audioscrobbler.com/2.0/";

/** Last.fm caps a chart page at this many artists. */
const PAGE_SIZE = 500;

/**
 * Now and then Last.fm never answers, and `fetch` would wait for minutes. Giving up sooner
 * lets the caller retry.
 */
const TIMEOUT_MS = 10_000;

/** Last.fm's error code for an artist it doesn't know. */
const ARTIST_NOT_FOUND = 6;

const ErrorSchema = z.object({ error: z.number(), message: z.string() });

/** Last.fm failed: it answered with an error of its own, or with an error status. */
export class LastfmError extends Error {
  override name = "LastfmError";
  /** Last.fm's error code, when it said what went wrong. */
  readonly code: number | undefined;
  /** The HTTP status, when Last.fm answered with an error status and no error of its own. */
  readonly status: number | undefined;

  constructor(message: string, { code, status }: { code?: number; status?: number } = {}) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function request(
  apiKey: string,
  params: Record<string, string>,
  fetchFn: typeof fetch,
): Promise<unknown> {
  const url = new URL(API_URL);
  // Last.fm reads a "+" in a value as a space even when it comes as %2B, so "Florence + the
  // Machine" would find an empty page of its own. Encoded twice, it gets through.
  const values = Object.entries({ ...params, api_key: apiKey, format: "json" }).map(
    ([key, value]) => [key, value.replaceAll("+", "%2B")],
  );
  url.search = new URLSearchParams(values).toString();
  const response = await fetchFn(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  const body: unknown = await response.json().catch(() => undefined);
  const error = ErrorSchema.safeParse(body);
  if (error.success) {
    const { error: code, message } = error.data;
    throw new LastfmError(`Last.fm error ${code}: ${message}`, { code });
  }
  if (!response.ok) {
    throw new LastfmError(`Last.fm responded ${response.status}`, { status: response.status });
  }
  return body;
}

const ChartPageSchema = z.object({
  artists: z.object({
    artist: z.array(
      z.object({
        name: z.string(),
        // Last.fm sends numbers as strings.
        listeners: z.coerce.number(),
      }),
    ),
  }),
});

export interface ChartArtist {
  name: string;
  listeners: number;
}

/** Fetches the top `count` artists of the chart, most listeners first. */
export async function fetchTopArtists(
  apiKey: string,
  count: number,
  fetchFn: typeof fetch = fetch,
): Promise<ChartArtist[]> {
  const artists: ChartArtist[] = [];
  for (let page = 1; artists.length < count; page++) {
    const body = await request(
      apiKey,
      {
        method: "chart.gettopartists",
        page: String(page),
        limit: String(Math.min(PAGE_SIZE, count)),
      },
      fetchFn,
    );
    const batch = ChartPageSchema.parse(body).artists.artist;
    if (batch.length === 0) break;
    artists.push(...batch);
  }
  return artists.slice(0, count);
}

const LibraryPageSchema = z.object({
  topartists: z.object({
    artist: z.array(z.object({ name: z.string(), playcount: z.coerce.number() })),
    "@attr": z.object({ totalPages: z.coerce.number() }),
  }),
});

export interface LibraryArtist {
  name: string;
  /** The user's scrobbles of this artist, all time. */
  playcount: number;
}

/**
 * Every artist a Last.fm user has played, all time, most played first. `pause` runs between
 * pages, so the caller can pace requests.
 */
export async function fetchLibrary(
  apiKey: string,
  user: string,
  fetchFn: typeof fetch = fetch,
  pause: () => Promise<void> = () => Promise.resolve(),
): Promise<LibraryArtist[]> {
  const artists: LibraryArtist[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    if (page > 1) await pause();
    const body = await request(
      apiKey,
      {
        method: "user.gettopartists",
        user,
        period: "overall",
        page: String(page),
        limit: String(PAGE_SIZE),
      },
      fetchFn,
    );
    const { artist, "@attr": attr } = LibraryPageSchema.parse(body).topartists;
    artists.push(...artist);
    pages = attr.totalPages;
  }
  return artists;
}

const TagArtistsSchema = z.object({
  topartists: z.object({ artist: z.array(z.object({ name: z.string() })) }),
});

/** The artists Last.fm's listeners tag most with `tag`, such as "80s", most tagged first. */
export async function fetchTagArtists(
  apiKey: string,
  tag: string,
  count: number,
  fetchFn: typeof fetch = fetch,
): Promise<string[]> {
  const names: string[] = [];
  for (let page = 1; names.length < count; page++) {
    const body = await request(
      apiKey,
      {
        method: "tag.gettopartists",
        tag,
        page: String(page),
        limit: String(Math.min(PAGE_SIZE, count)),
      },
      fetchFn,
    );
    const batch = TagArtistsSchema.parse(body).topartists.artist;
    if (batch.length === 0) break;
    names.push(...batch.map((a) => a.name));
  }
  return names.slice(0, count);
}

const ArtistInfoSchema = z.object({
  artist: z.object({ stats: z.object({ listeners: z.coerce.number() }) }),
});

/** An artist's listener count under exactly this name, or 0 if Last.fm doesn't know it. */
export async function fetchListeners(
  apiKey: string,
  artist: string,
  fetchFn: typeof fetch = fetch,
): Promise<number> {
  try {
    // No autocorrect: it could send the name back to the spelling being fixed.
    const body = await request(apiKey, { method: "artist.getinfo", artist }, fetchFn);
    return ArtistInfoSchema.parse(body).artist.stats.listeners;
  } catch (error) {
    if (error instanceof LastfmError && error.code === ARTIST_NOT_FOUND) return 0;
    throw error;
  }
}

const TopTagsSchema = z.object({
  toptags: z.object({
    // An artist with no tags gets an empty list, or no `tag` at all.
    tag: z.array(z.object({ name: z.string(), count: z.coerce.number() })).default([]),
  }),
});

export interface Tag {
  name: string;
  /** How often listeners use it for this artist, scaled so the top tag is 100. */
  count: number;
}

/** An artist's tags, most used first. Empty for an artist Last.fm doesn't know. */
export async function fetchTopTags(
  apiKey: string,
  artist: string,
  fetchFn: typeof fetch = fetch,
): Promise<Tag[]> {
  try {
    const body = await request(apiKey, { method: "artist.gettoptags", artist }, fetchFn);
    return TopTagsSchema.parse(body).toptags.tag;
  } catch (error) {
    if (error instanceof LastfmError && error.code === ARTIST_NOT_FOUND) return [];
    throw error;
  }
}
