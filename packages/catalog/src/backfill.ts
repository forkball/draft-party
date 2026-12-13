// What both backfill scripts share: their pace with the services, retrying a lookup through a
// bad patch, and editing artists.yml in place.
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import { isMap, parseDocument, type Document, type YAMLMap } from "yaml";
import { isRetryable } from "./deezer.ts";
import { parseCatalog, type Artist } from "./schema.ts";
import { DEEZER_GAP_MS, parseMusicBrainzGap, spaced } from "./spaced.ts";

/** A backfill keeps trying through a rate limit rather than skipping the artist. */
export function backfillFetches(env: NodeJS.ProcessEnv = process.env): {
  musicbrainz: typeof fetch;
  deezer: typeof fetch;
} {
  return {
    musicbrainz: spaced(parseMusicBrainzGap(env.MUSICBRAINZ_GAP_MS), { retries: Infinity }),
    deezer: spaced(DEEZER_GAP_MS, { retries: Infinity }),
  };
}

/**
 * Runs `lookUp`, trying again what's worth it (rate limits, timeouts, dropped connections),
 * waiting twice as long each time.
 */
export async function retrying<T>(
  lookUp: () => Promise<T>,
  {
    attempts = 5,
    wait = (ms: number) => sleep(ms),
  }: { attempts?: number; wait?: (ms: number) => Promise<unknown> } = {},
): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await lookUp();
    } catch (error) {
      if (!isRetryable(error) || attempt === attempts) throw error;
      await wait(2 ** attempt * 1000);
    }
  }
}

/** The catalog file, open for edits that keep its comments and layout. */
export interface CatalogFile {
  doc: Document;
  artists: Artist[];
  /** Artist `i`'s entry, to set or delete its fields. */
  entry: (i: number) => YAMLMap;
  save: () => Promise<void>;
}

export async function openCatalogFile(path: string): Promise<CatalogFile> {
  const doc = parseDocument(await readFile(path, "utf8"));
  return {
    doc,
    artists: parseCatalog(doc.toJS(), path),
    entry(i) {
      const node = doc.get(i);
      if (!isMap(node)) throw new Error(`entry ${i + 1} isn't an artist`);
      return node;
    },
    save: () => writeFile(path, doc.toString({ lineWidth: 0, flowCollectionPadding: false })),
  };
}
