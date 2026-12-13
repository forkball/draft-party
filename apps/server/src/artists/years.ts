import { isRetryable } from "@draft/catalog/deezer";
import { topTrackYears } from "@draft/catalog/years";
import type { Pool } from "../db/pool.ts";
import {
  getArtistDeezerIds,
  listAddedArtistsWithoutYears,
  setArtistYears,
} from "../db/queries/artists.queries.ts";
import type { Catalog } from "./catalog.ts";
import { MUSICBRAINZ_GAP_MS, spaced } from "@draft/catalog/spaced";
import { deezerIdOf } from "./rows.ts";

/** Where a lookup reports what happened: the logger of whatever asked for it. */
export interface Logger {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
}

/**
 * The years an artist's top tracks on their Deezer page first came out, as the years backfill
 * finds them (see `@draft/catalog`'s `years.ts`). Null when Deezer has no page for the ID.
 * Throws a `LookupError` when a service fails.
 */
export type LookUpYears = (deezerId: number) => Promise<number[] | null>;

export function createYearsLookup({
  fetchFn = fetch,
  musicbrainz = spaced(MUSICBRAINZ_GAP_MS, { fetchFn }),
}: {
  fetchFn?: typeof fetch;
  /** Spaced under MusicBrainz's limit, and shared with the server's other lookups. */
  musicbrainz?: typeof fetch;
} = {}): LookUpYears {
  return async (deezerId) => {
    const found = await topTrackYears(deezerId, { fetchFn, musicbrainz });
    return found && found.tracks.flatMap((track) => track.year ?? []);
  };
}

/**
 * Fills in the years of artists the import doesn't have, so admins' additions can be drafted
 * by decade. The years backfill only covers `artists.yml`, so this looks them up on the server,
 * in the background, one artist at a time: a lookup takes 10–30 seconds, at MusicBrainz's pace.
 */
export interface ArtistYears {
  /** Looks up an artist's years again, as after their Deezer page changed. */
  refresh(artistId: string, log: Logger): void;
  /** Looks up the years of every added artist who has none yet, as after one is added. */
  catchUp(log: Logger): void;
  /** Resolves once nothing is queued or running, not counting retries waiting. For tests. */
  idle(): Promise<void>;
  /** Stops after the lookup running now, dropping the rest and the retries waiting. */
  stop(): Promise<void>;
}

/**
 * A lookup that fails in a way worth retrying, as when MusicBrainz turns the server away, is
 * queued again after these waits, and then every hour until it works, rather than leaving the
 * artist's decades unknown until the next restart. Other artists are looked up meanwhile.
 */
export const RETRY_LATER_MS = [5_000, 30_000, 2 * 60_000, 10 * 60_000, 30 * 60_000, 60 * 60_000];

export function createArtistYears({
  db,
  catalog,
  lookUp,
  retryLaterMs = RETRY_LATER_MS,
}: {
  db: Pool;
  catalog: Catalog;
  lookUp: LookUpYears;
  /** The waits before a failed lookup is tried again. Tests pass short ones. */
  retryLaterMs?: readonly number[];
}): ArtistYears {
  // By artist, with the logger of what asked: one lookup each, however often they're asked for.
  const queue = new Map<string, Logger>();
  // By artist, how many lookups in a row have failed, and the retry waiting.
  const failures = new Map<string, number>();
  const later = new Map<string, NodeJS.Timeout>();
  let running: Promise<void> | null = null;
  // Catch-ups still finding who to queue.
  const finding = new Set<Promise<void>>();
  let stopped = false;

  async function fill(artistId: string, log: Logger): Promise<void> {
    const [row] = await getArtistDeezerIds.run({ id: artistId }, db);
    const deezerId = row ? deezerIdOf(row) : null;
    if (deezerId === null) return;
    const years = await lookUp(deezerId);
    // A page changed while it was looked up is queued again, and looked up after.
    const [now] = await getArtistDeezerIds.run({ id: artistId }, db);
    if (!now || deezerIdOf(now) !== deezerId) return;
    await setArtistYears.run({ id: artistId, years: years ?? [] }, db);
    catalog.invalidate();
    log.info({ artistId, years }, "artist years looked up");
  }

  function run() {
    running ??= (async () => {
      while (!stopped) {
        const next = queue.entries().next();
        if (next.done) break;
        const [artistId, log] = next.value;
        queue.delete(artistId);
        await fill(artistId, log).then(
          () => failures.delete(artistId),
          (error: unknown) => failed(artistId, log, error),
        );
      }
      running = null;
    })();
  }

  function failed(artistId: string, log: Logger, error: unknown) {
    if (stopped || !isRetryable(error)) {
      failures.delete(artistId);
      log.warn({ err: error, artistId }, "artist years lookup failed");
      return;
    }
    const count = (failures.get(artistId) ?? 0) + 1;
    failures.set(artistId, count);
    const retryInMs = retryLaterMs[Math.min(count, retryLaterMs.length) - 1]!;
    log.warn({ err: error, artistId, retryInMs }, "artist years lookup failed");
    const timer = setTimeout(() => {
      later.delete(artistId);
      enqueue(artistId, log);
    }, retryInMs);
    // A retry waiting doesn't keep the process alive.
    timer.unref();
    later.set(artistId, timer);
  }

  function enqueue(artistId: string, log: Logger) {
    if (stopped) return;
    // Asked for again, as after a new Deezer page: looked up now rather than when the retry is due.
    clearTimeout(later.get(artistId));
    later.delete(artistId);
    queue.set(artistId, log);
    run();
  }

  return {
    refresh: enqueue,

    catchUp(log) {
      const found = listAddedArtistsWithoutYears.run(undefined, db).then(
        (rows) => {
          for (const { id } of rows) enqueue(id, log);
        },
        (error: unknown) => log.warn({ err: error }, "artist years lookup failed"),
      );
      finding.add(found);
      void found.finally(() => finding.delete(found));
    },

    async idle() {
      while (finding.size > 0 || running) {
        await Promise.all([...finding]);
        await running;
      }
    },

    async stop() {
      stopped = true;
      queue.clear();
      for (const timer of later.values()) clearTimeout(timer);
      later.clear();
      await running;
    },
  };
}
