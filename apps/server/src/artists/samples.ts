import type { ArtistSample, SampleSource, SampleTrack } from "@draft/api";
import { deezer, isChristmasSong, isRetryable, LookupError } from "@draft/catalog/deezer";
import { findITunesArtist, topITunesTracks } from "@draft/catalog/itunes";
import { z } from "zod";
import type { Pool } from "../db/pool.ts";
import { listArtistRows } from "../db/queries/artists.queries.ts";
import { fail, ok, type Result } from "../shared/result.ts";
import type { Catalog } from "./catalog.ts";
import { deezerIdOf, displayName } from "./rows.ts";

type SampleError = "artist_not_found" | "no_sample";

/** The services' names, for logs. */
const SOURCE_NAMES: Record<SampleSource, string> = { deezer: "Deezer", itunes: "iTunes" };

/**
 * Samples of artists: the previews of their top tracks on Deezer, by their Deezer ID, or on
 * iTunes, by their name, as `SAMPLE_SOURCE` picks.
 */
export interface SampleService {
  /** Where samples come from, as logs name it. */
  readonly sourceName: string;
  /** Throws a `LookupError` when the source fails, so the route logs why. */
  sample(artistId: string): Promise<Result<ArtistSample, SampleError>>;
}

/** A player waits on this, so give up long before they would. */
const TIMEOUT_MS = 5_000;

/** How many top tracks to play one after another: two and a half minutes of samples. */
const TRACKS = 5;
const PREVIEW_MS = 30_000;
/**
 * Deezer's top tracks include the ones the artist is only featured on, and in December their
 * Christmas songs, which are skipped, so more are asked for than are played.
 */
const CANDIDATES = 25;

/**
 * Deezer's preview links stop working a few minutes after they're made (`exp` in the link),
 * so they're kept until shortly before then: long enough for the browser to play every track,
 * the last one starting two minutes after the first.
 */
const EXPIRY_MARGIN_MS = TRACKS * PREVIEW_MS + 60_000;
/** For links without an `exp`, and for "no sample", which changes rarely. */
const DEFAULT_TTL_MS = 10 * 60_000;
/**
 * iTunes's links don't expire, and Apple allows few requests, so its answers are kept for as
 * long as top songs take to change.
 */
const ITUNES_TTL_MS = 24 * 60 * 60_000;

const TopSchema = z.object({
  data: z.array(
    z.object({
      title: z.string(),
      link: z.string(),
      preview: z.string().optional(),
      album: z.object({ title: z.string() }).optional(),
      // The track's main artist, not those featured on it.
      artist: z.object({ id: z.number() }).optional(),
    }),
  ),
});

/** When a preview link stops working, from its `exp` (epoch seconds), if it says. */
export function previewExpiry(url: string): number | undefined {
  // As in `…mp3?hdnea=exp=1796399819~acl=…`.
  const exp = /[?&~=]exp=(\d+)/.exec(url);
  return exp ? Number(exp[1]) * 1000 : undefined;
}

interface Cached {
  sample: ArtistSample | null;
  until: number;
}

/** A sample of the tracks found, kept until `until`, or none when there are none. */
function toCached(tracks: SampleTrack[], until: number, clock: () => number): Cached {
  const [first, ...next] = tracks;
  return first
    ? { sample: { ...first, next }, until }
    : { sample: null, until: clock() + DEFAULT_TTL_MS };
}

export function createSampleService({
  db,
  catalog,
  clock,
  source = "deezer",
  deezerFetch = fetch,
  itunesFetch = fetch,
}: {
  db: Pool;
  catalog: Catalog;
  clock: () => number;
  source?: SampleSource;
  /** Tests pass a fake Deezer. */
  deezerFetch?: typeof fetch;
  /** Tests pass a fake iTunes. */
  itunesFetch?: typeof fetch;
}): SampleService {
  // By Deezer ID or by name, so an admin's fix takes effect at once. The catalog is a few
  // hundred artists, so it stays small without evicting.
  const cache = new Map<string, Promise<Cached>>();

  async function fromDeezer(deezerId: number): Promise<Cached> {
    const top = await deezer(
      deezerFetch,
      `/artist/${deezerId}/top?limit=${CANDIDATES}`,
      TopSchema,
      { timeoutMs: TIMEOUT_MS },
    );
    // Deezer has no page for the ID, as when it was deleted.
    if (!top) return { sample: null, until: clock() + DEFAULT_TTL_MS };
    const tracks = top.data
      .flatMap((t) =>
        t.preview && t.artist?.id === deezerId && !isChristmasSong(t.title, t.album?.title)
          ? [{ previewUrl: t.preview, track: t.title, trackUrl: t.link, source: "deezer" as const }]
          : [],
      )
      .slice(0, TRACKS);
    // Kept until the first of the links expires, so every track can still play.
    const expiries = tracks.flatMap((t) => previewExpiry(t.previewUrl) ?? []);
    const until =
      expiries.length === 0 ? clock() + DEFAULT_TTL_MS : Math.min(...expiries) - EXPIRY_MARGIN_MS;
    return toCached(tracks, until, clock);
  }

  async function fromITunes(name: string): Promise<Cached> {
    const options = { timeoutMs: TIMEOUT_MS };
    const artistId = await findITunesArtist(itunesFetch, name, options);
    if (artistId === null) return { sample: null, until: clock() + DEFAULT_TTL_MS };
    const tracks = await topITunesTracks(itunesFetch, artistId, TRACKS, options);
    return toCached(
      tracks.map((t) => ({
        previewUrl: t.previewUrl,
        track: t.title,
        trackUrl: t.trackUrl,
        source: "itunes" as const,
      })),
      clock() + ITUNES_TTL_MS,
      clock,
    );
  }

  /** One request per artist at a time, however many players press play. */
  function cached(key: string, load: () => Promise<Cached>): Promise<Cached> {
    const hit = cache.get(key);
    if (hit) return hit;
    const fetching = load();
    cache.set(key, fetching);
    // A failure isn't kept, so the next press tries again.
    fetching.catch(() => cache.delete(key));
    return fetching;
  }

  return {
    sourceName: SOURCE_NAMES[source],
    async sample(artistId) {
      await catalog.ready();
      const [row] = await listArtistRows.run({ id: artistId }, db);
      if (!row) return fail("artist_not_found");
      let key: string;
      let load: () => Promise<Cached>;
      if (source === "itunes") {
        const name = displayName(row);
        key = `itunes:${name}`;
        load = () => fromITunes(name);
      } else {
        const deezerId = deezerIdOf(row);
        if (deezerId === null) return fail("no_sample");
        key = `deezer:${deezerId}`;
        load = () => fromDeezer(deezerId);
      }

      let entry: Cached;
      try {
        entry = await cached(key, load);
        if (entry.until <= clock()) {
          cache.delete(key);
          entry = await cached(key, load);
        }
      } catch (cause) {
        // Timeouts and unexpected answers too, so every failure reaches the route as the source's.
        const retry = isRetryable(cause);
        const status = cause instanceof LookupError ? cause.status : undefined;
        throw new LookupError(
          `${SOURCE_NAMES[source]} failed for artist ${artistId} (${key})`,
          retry,
          status,
          { cause },
        );
      }
      return entry.sample ? ok(entry.sample) : fail("no_sample");
    },
  };
}
