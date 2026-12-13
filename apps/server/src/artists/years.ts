import { LookupError } from "@draft/catalog/deezer";
import { topTrackYears } from "@draft/catalog/years";
import { setTimeout as sleep } from "node:timers/promises";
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
  /** Resolves once nothing is queued or running. For tests. */
  idle(): Promise<void>;
  /** Stops after the lookup running now, dropping the rest. */
  stop(): Promise<void>;
}

/** A lookup MusicBrainz or Deezer refused for now is tried again this many times. */
const RETRIES = 3;

export function createArtistYears({
  db,
  catalog,
  lookUp,
}: {
  db: Pool;
  catalog: Catalog;
  lookUp: LookUpYears;
}): ArtistYears {
  // By artist, with the logger of what asked: one lookup each, however often they're asked for.
  const queue = new Map<string, Logger>();
  let running: Promise<void> | null = null;
  // Catch-ups still finding who to queue.
  const finding = new Set<Promise<void>>();
  let stopped = false;

  async function yearsOf(deezerId: number): Promise<number[] | null> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await lookUp(deezerId);
      } catch (error) {
        const retry = error instanceof LookupError && error.retry;
        if (!retry || attempt === RETRIES || stopped) throw error;
        await sleep(2 ** attempt * 2_000);
      }
    }
  }

  async function fill(artistId: string, log: Logger): Promise<void> {
    const [row] = await getArtistDeezerIds.run({ id: artistId }, db);
    const deezerId = row ? deezerIdOf(row) : null;
    if (deezerId === null) return;
    const years = await yearsOf(deezerId);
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
        await fill(artistId, log).catch((error: unknown) =>
          log.warn({ err: error, artistId }, "artist years lookup failed"),
        );
      }
      running = null;
    })();
  }

  function enqueue(artistId: string, log: Logger) {
    if (stopped) return;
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
      await running;
    },
  };
}
