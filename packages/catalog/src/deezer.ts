import { z } from "zod";
import { parseDeezerId, type DeezerCheck } from "@draft/festival";

/**
 * Finds each artist's page on Deezer, so players can hear a sample of them. Only the catalog
 * scripts use this, when the catalog is built: the game never searches for artists.
 *
 * Deezer's own search, taking the artist with exactly the name and the most fans, gets almost
 * every artist right. It can't tell apart artists who share a name ("Mike", "Whitney"), so
 * then MusicBrainz's link to the artist's Deezer page decides. Those links can point at a
 * deleted or empty duplicate page, though, so one only counts when its page has a sample.
 * MusicBrainz is only asked when the search is unsure, because it allows one request a second.
 */

export const DEEZER_URL = "https://api.deezer.com";
export const MUSICBRAINZ_URL = "https://musicbrainz.org/ws/2";

/** MusicBrainz asks every client to say who it is. */
const USER_AGENT = "draft-party-catalog/1.0 (https://github.com/forkball/draft-party)";

/** Both services now and then hang; giving up lets the caller retry. */
const DEFAULT_TIMEOUT_MS = 15_000;

/** MusicBrainz's search score (0–100) below which a result isn't the artist we asked for. */
const MIN_SCORE = 90;

/**
 * Among Deezer artists with exactly the name, the runner-up having more than this share of
 * the top one's fans makes the pick a guess worth checking by hand.
 */
const CLOSE_RUNNER_UP = 0.1;

/** Deezer's error for an artist it doesn't have, or no longer has. */
const DEEZER_NOT_FOUND = 800;
/** Deezer's error for too many requests. */
const DEEZER_QUOTA = 4;

/**
 * Deezer or MusicBrainz failed: one couldn't be reached, answered with an error, or answered
 * something unexpected.
 */
export class LookupError extends Error {
  override name = "LookupError";
  /** Worth trying again: a rate limit or a server error, not a bad answer. */
  readonly retry: boolean;
  /** The HTTP status, when the service answered with an error status. */
  readonly status: number | undefined;

  constructor(message: string, retry: boolean, status?: number, options?: ErrorOptions) {
    super(message, options);
    this.retry = retry;
    this.status = status;
  }
}

/**
 * Whether a failed request is worth trying again: one the service turned away or failed on, or
 * one that got no answer, as when it timed out or the connection dropped. Not an answer that
 * says no, such as a 404, or one that doesn't fit what was expected.
 */
export function isRetryable(error: unknown): boolean {
  if (error instanceof LookupError) return error.retry;
  return !(error instanceof z.ZodError);
}

export type Fetch = typeof fetch;

export interface RequestOptions {
  /** How long to wait for an answer. A player waiting on one gives up sooner than a script. */
  timeoutMs?: number;
}

export async function getJson(
  fetchFn: Fetch,
  url: string,
  { timeoutMs = DEFAULT_TIMEOUT_MS }: RequestOptions = {},
): Promise<unknown> {
  const response = await fetchFn(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const retry = response.status === 429 || response.status >= 500;
    throw new LookupError(`${url}: HTTP ${response.status}`, retry, response.status);
  }
  return response.json();
}

const DeezerErrorSchema = z.object({ error: z.object({ code: z.number(), message: z.string() }) });

/** Deezer answers errors with status 200 and an `error` object. Null for "not found". */
export async function deezer<T extends z.ZodType>(
  fetchFn: Fetch,
  path: string,
  schema: T,
  options?: RequestOptions,
): Promise<z.infer<T> | null> {
  const body = await getJson(fetchFn, `${DEEZER_URL}${path}`, options);
  const error = DeezerErrorSchema.safeParse(body);
  if (error.success) {
    const { code, message } = error.data.error;
    if (code === DEEZER_NOT_FOUND) return null;
    throw new LookupError(`Deezer error ${code}: ${message}`, code === DEEZER_QUOTA);
  }
  return schema.parse(body);
}

const DeezerArtistSchema = z.object({
  id: z.number(),
  name: z.string(),
  nb_fan: z.number().optional(),
});
type DeezerArtist = z.infer<typeof DeezerArtistSchema>;

const SearchSchema = z.object({ data: z.array(DeezerArtistSchema) });
const TopSchema = z.object({
  data: z.array(z.object({ preview: z.string().optional() })),
});

const MusicBrainzSearchSchema = z.object({
  artists: z.array(z.object({ id: z.string(), name: z.string(), score: z.number() })),
});
const MusicBrainzArtistSchema = z.object({
  relations: z.array(z.object({ url: z.object({ resource: z.string() }).optional() })).default([]),
});

/**
 * A name as both services might spell it: no accents, case, punctuation, "&" or leading
 * "The", so "The Beatles" and "Beatles", or "Beyoncé" and "Beyonce", are the same name.
 */
export function matchKey(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replaceAll("&", "and")
    .replace(/^the /, "")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

/** The Deezer artist IDs in MusicBrainz links, such as `https://www.deezer.com/artist/399`. */
export function deezerIdsFromLinks(links: readonly string[]): number[] {
  // Only links: a bare number would read as an ID.
  const ids = links.flatMap((link) => (link.includes("/") ? (parseDeezerId(link) ?? []) : []));
  return [...new Set(ids)];
}

export interface DeezerMatch {
  /** Their Deezer artist ID, or null when nothing matched. */
  id: number | null;
  /** Whether their page has a sample to play. */
  preview: boolean;
  /**
   * Whether other Deezer artists share the name and MusicBrainz didn't say which one it is:
   * the one with the most fans is a guess worth checking.
   */
  sharedName: boolean;
}

/** Why a match is worth an admin's check, or null when it's sure: see `DeezerCheck`. */
export function checkOf(match: DeezerMatch): DeezerCheck | null {
  if (match.id === null) return null;
  if (match.sharedName) return "shared-name";
  return match.preview ? null : "no-sample";
}

/**
 * Looks one artist up. `musicbrainz` is called for MusicBrainz requests, which the caller
 * must space a second apart, and `fetchFn` for Deezer's.
 */
export async function matchDeezer(
  name: string,
  { fetchFn = fetch, musicbrainz = fetchFn }: { fetchFn?: Fetch; musicbrainz?: Fetch } = {},
): Promise<DeezerMatch> {
  const key = matchKey(name);
  // Cached: the search's pick can be one of MusicBrainz's links too.
  const previews = new Map<number, Promise<boolean>>();
  const hasPreview = (id: number) => {
    let preview = previews.get(id);
    if (!preview) {
      preview = deezer(fetchFn, `/artist/${id}/top?limit=1`, TopSchema).then((top) =>
        Boolean(top?.data[0]?.preview),
      );
      previews.set(id, preview);
    }
    return preview;
  };

  // 1. Deezer's search: the exact name with the most fans, when nobody else comes close.
  const search = new URLSearchParams({ q: name, limit: "10" });
  const results = await deezer(fetchFn, `/search/artist?${search.toString()}`, SearchSchema);
  const exact = (results?.data ?? [])
    .filter((a) => matchKey(a.name) === key)
    .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0));
  const best = exact[0];
  const runnerUp = exact[1];
  const close =
    runnerUp !== undefined && (runnerUp.nb_fan ?? 0) > (best?.nb_fan ?? 0) * CLOSE_RUNNER_UP;
  const bestHasPreview = best !== undefined && (await hasPreview(best.id));
  if (best && bestHasPreview && !close) return { id: best.id, preview: true, sharedName: false };

  // 2. Unsure: MusicBrainz's links, when one of them is live and has a sample.
  const linked = await musicBrainzLinks(name, key, fetchFn, musicbrainz);
  for (const artist of linked) {
    if (await hasPreview(artist.id)) return { id: artist.id, preview: true, sharedName: false };
  }

  // 3. Still the search's pick, flagged when it's a guess. A page without a sample can get
  // one later, so it still beats nothing.
  if (best) {
    return {
      id: best.id,
      preview: bestHasPreview,
      sharedName: close,
    };
  }
  const fallback = linked[0];
  if (fallback) return { id: fallback.id, preview: false, sharedName: false };
  return { id: null, preview: false, sharedName: false };
}

/**
 * The live Deezer pages MusicBrainz links the artist to, most fans first: several happen when
 * Deezer has duplicate pages, and the real one has the most fans.
 */
async function musicBrainzLinks(
  name: string,
  key: string,
  fetchFn: Fetch,
  musicbrainz: Fetch,
): Promise<DeezerArtist[]> {
  const query = new URLSearchParams({ query: `artist:"${name}"`, limit: "10", fmt: "json" });
  const found = MusicBrainzSearchSchema.parse(
    await getJson(musicbrainz, `${MUSICBRAINZ_URL}/artist?${query.toString()}`),
  );
  const mbArtist = found.artists.find((a) => a.score >= MIN_SCORE && matchKey(a.name) === key);
  if (!mbArtist) return [];
  const details = MusicBrainzArtistSchema.parse(
    await getJson(musicbrainz, `${MUSICBRAINZ_URL}/artist/${mbArtist.id}?inc=url-rels&fmt=json`),
  );
  const links = details.relations.flatMap((r) => (r.url ? [r.url.resource] : []));
  const pages = await Promise.all(
    deezerIdsFromLinks(links).map((id) => deezer(fetchFn, `/artist/${id}`, DeezerArtistSchema)),
  );
  return pages
    .filter((artist) => artist !== null)
    .sort((a, b) => (b.nb_fan ?? 0) - (a.nb_fan ?? 0));
}

/**
 * Words that mark a Christmas song, in its title or its album's: a Christmas album's covers,
 * such as "Let It Snow", don't always say so themselves. Only phrases that rarely mean
 * anything else, so "Santa Monica" and Three Dog Night's "Joy to the World" still play.
 */
const CHRISTMAS =
  /christmas|\bx-?mas\b|\bsanta (claus|baby|tell me)|\bdear santa|jingle bell|\bsleigh|mistletoe|\brudolph|\breindeer|\bsnowman|silent night|holy night|navidad|\bno[eë]l\b|let it snow|winter wonderland|little drummer boy|deck the hall|holly jolly|happy holidays|mele kalikimaka|fairytale of new york/iu;

/** Whether a track is a Christmas song, from its title and its album's. */
export function isChristmasSong(title: string, album = ""): boolean {
  return CHRISTMAS.test(title) || CHRISTMAS.test(album);
}
