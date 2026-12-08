import { setTimeout as sleep } from "node:timers/promises";
import type { Pool } from "../db/pool.ts";
import {
  keepStaleListeners,
  listStaleListeners,
  setRescoredListeners,
} from "../db/queries/artists.queries.ts";
import type { Catalog } from "./catalog.ts";
import type { LookUpPopularity } from "./lookup.ts";
import type { Logger } from "./years.ts";

/**
 * Brings artists whose `listeners` still holds a plain listener count up to popularity from
 * listeners and scrobbles, like everyone else's. Those are artists the import doesn't have,
 * such as admins' additions from before scrobbles counted: the migration that started counting
 * them marks them. Once each is looked up the mark goes, so after the first boot this finds
 * nobody.
 */
export interface ListenerRescore {
  /** Looks up every marked artist, one at a time. Failures are logged and tried next boot. */
  run(log: Logger): Promise<void>;
  /** Stops after the lookup running now. */
  stop(): Promise<void>;
}

/** Last.fm's terms ask for no more than 5 requests a second. */
const REQUEST_GAP_MS = 250;

export function createListenerRescore({
  db,
  catalog,
  lookUp,
  gapMs = REQUEST_GAP_MS,
}: {
  db: Pool;
  catalog: Catalog;
  /** Null without a Last.fm key: the marks stay until there is one. */
  lookUp: LookUpPopularity | null;
  gapMs?: number;
}): ListenerRescore {
  let running: Promise<void> | null = null;
  let stopped = false;

  async function rescore(log: Logger): Promise<void> {
    const rows = await listStaleListeners.run(undefined, db);
    if (rows.length === 0) return;
    if (!lookUp) {
      log.warn(
        { artists: rows.length },
        "artists' popularity not rescored: LASTFM_API_KEY isn't set",
      );
      return;
    }
    let changed = false;
    for (const [i, row] of rows.entries()) {
      if (stopped) break;
      if (i > 0) await sleep(gapMs);
      // The name the lookup that added them used: Last.fm's spelling, or else the admin's.
      const name = row.lastfm_name ?? row.name!;
      try {
        const popularity = await lookUp(name);
        if (popularity > 0) {
          await setRescoredListeners.run({ id: row.id, listeners: popularity }, db);
          changed = true;
          log.info({ artistId: row.id, popularity }, "artist popularity rescored");
        } else {
          await keepStaleListeners.run({ id: row.id }, db);
          log.warn({ artistId: row.id, name }, "artist popularity not rescored: not on Last.fm");
        }
      } catch (error) {
        log.warn({ err: error, artistId: row.id }, "artist popularity rescore failed");
      }
    }
    if (changed) catalog.invalidate();
  }

  return {
    run(log) {
      running ??= rescore(log)
        .catch((error: unknown) => log.warn({ err: error }, "artist popularity rescore failed"))
        .finally(() => {
          running = null;
        });
      return running;
    },
    async stop() {
      stopped = true;
      await running;
    },
  };
}
