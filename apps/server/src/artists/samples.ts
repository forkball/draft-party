import type { ArtistSample } from "@draft/api";
import { z } from "zod";
import type { Pool } from "../db/pool.ts";
import { getArtistDeezerIds } from "../db/queries/artists.queries.ts";
import type { Result } from "../shared/result.ts";
import type { Catalog } from "./catalog.ts";
import { deezerIdOf } from "./rows.ts";

export type SampleError = "artist_not_found" | "no_sample";

/** Deezer didn't answer, or not as expected. Thrown, so the route logs why. */
export class DeezerError extends Error {
  override name = "DeezerError";
}

/** Samples of artists: the previews of their top tracks on Deezer. */
export interface SampleService {
  /** Throws a `DeezerError` when Deezer fails. */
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

export function createSampleService({
  db,
  catalog,
  clock,
  fetchFn = fetch,
}: {
  db: Pool;
  catalog: Catalog;
  clock: () => number;
  /** Tests pass a fake Deezer. */
  fetchFn?: typeof fetch;
}): SampleService {
  // By Deezer ID, so an admin's fix takes effect at once. The catalog is a few hundred
  // artists, so it stays small without evicting.
  const cache = new Map<number, Promise<Cached>>();

  async function fetchSample(deezerId: number): Promise<Cached> {
    const response = await fetchFn(
      `https://api.deezer.com/artist/${deezerId}/top?limit=${CANDIDATES}`,
      {
        signal: AbortSignal.timeout(TIMEOUT_MS),
      },
    );
    if (!response.ok) throw new Error(`Deezer: HTTP ${response.status}`);
    const body: unknown = await response.json();
    // Deezer answers errors with 200 and an `error` object, such as for a deleted page.
    const top = TopSchema.safeParse(body);
    if (!top.success) {
      if (typeof body === "object" && body !== null && "error" in body) {
        return { sample: null, until: clock() + DEFAULT_TTL_MS };
      }
      throw new Error("Deezer: unexpected answer");
    }
    const tracks = top.data.data
      .flatMap((t) =>
        t.preview && t.artist?.id === deezerId && !isChristmasSong(t.title, t.album?.title)
          ? [{ previewUrl: t.preview, track: t.title, trackUrl: t.link }]
          : [],
      )
      .slice(0, TRACKS);
    const [first, ...next] = tracks;
    if (!first) return { sample: null, until: clock() + DEFAULT_TTL_MS };
    // Kept until the first of the links expires, so every track can still play.
    const expiries = tracks.flatMap((t) => previewExpiry(t.previewUrl) ?? []);
    return {
      sample: { ...first, next },
      until:
        expiries.length === 0 ? clock() + DEFAULT_TTL_MS : Math.min(...expiries) - EXPIRY_MARGIN_MS,
    };
  }

  /** One request per artist at a time, however many players press play. */
  function cached(deezerId: number): Promise<Cached> {
    const hit = cache.get(deezerId);
    if (hit) return hit;
    const fetching = fetchSample(deezerId);
    cache.set(deezerId, fetching);
    // A failure isn't kept, so the next press tries Deezer again.
    fetching.catch(() => cache.delete(deezerId));
    return fetching;
  }

  return {
    async sample(artistId) {
      await catalog.ready();
      const [row] = await getArtistDeezerIds.run({ id: artistId }, db);
      if (!row) return { ok: false, error: "artist_not_found" };
      const deezerId = deezerIdOf(row);
      if (deezerId === null) return { ok: false, error: "no_sample" };

      let entry: Cached;
      try {
        entry = await cached(deezerId);
        if (entry.until <= clock()) {
          cache.delete(deezerId);
          entry = await cached(deezerId);
        }
      } catch (cause) {
        throw new DeezerError(`Deezer failed for artist ${artistId} (Deezer ID ${deezerId})`, {
          cause,
        });
      }
      return entry.sample ? { ok: true, value: entry.sample } : { ok: false, error: "no_sample" };
    },
  };
}
