import { createHash } from "node:crypto";
import type { Artist, CatalogSource } from "@draft/catalog";
import type { PoolClient } from "pg";
import type { Pool } from "../db/pool.ts";
import {
  insertCatalogImport,
  latestCatalogImport,
  listArtistRows,
  unlistArtistsNotIn,
  upsertImportedArtists,
} from "../db/queries/artists.queries.ts";
import { withTransaction } from "../db/transaction.ts";
import { carryOverCatalogEdits } from "./edits.ts";
import { catalogFromRows, type CatalogArtist } from "./rows.ts";

export {
  catalogFromRows,
  roomDecadesOf,
  deezerCheckOf,
  deezerIdOf,
  displayName,
  isListed,
  trackDecadesOf,
  type ArtistRow,
  type CatalogArtist,
} from "./rows.ts";

/** The artists drafts start from: the `artists` table, kept up to date with the import. */
export interface Catalog extends CatalogSource {
  getArtists(): Promise<CatalogArtist[]>;
  /** The import the server applies, `artists.yml`. The API checks it on boot. */
  readonly source: CatalogSource;
  /** Applies the import if it changed. Once per process, before the table is first read. */
  ready(): Promise<void>;
  /** Forgets the cached catalog, after an edit. */
  invalidate(): void;
}

/** Serializes everything that edits the catalog: imports and admins' reviews. */
export async function lockCatalog(client: PoolClient): Promise<void> {
  await client.query("select pg_advisory_xact_lock(hashtext('catalog'))");
}

/** Identifies an import's artists, so the same one isn't applied twice. */
export function importHash(artists: readonly Artist[]): string {
  const sorted = [...artists]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((a) => [
      a.id,
      a.name,
      a.popularity,
      a.genres,
      a.deezer ?? null,
      a.deezer_check ?? null,
      a.years ?? [],
    ]);
  return createHash("sha256").update(JSON.stringify(sorted)).digest("hex");
}

/**
 * Writes an import into the table, unless it's the one applied last. It sets only the
 * import's columns, so admins' decisions stand, and marks artists it no longer has as out of
 * it, without deleting them. Returns whether it changed anything. Run it in a transaction.
 */
export async function applyImport(
  client: PoolClient,
  artists: readonly Artist[],
): Promise<boolean> {
  await lockCatalog(client);
  const hash = importHash(artists);
  const [latest] = await latestCatalogImport.run(undefined, client);
  if (latest?.hash === hash) return false;

  const rows = artists.map((a) => ({
    id: a.id,
    name: a.name,
    listeners: Math.max(1, Math.round(a.popularity)),
    genres: a.genres,
    deezer: a.deezer ?? null,
    deezer_check: a.deezer_check ?? null,
    years: a.years ?? [],
  }));
  // As a string: pg would send an array as a Postgres array, not JSON.
  await upsertImportedArtists.run({ artists: JSON.stringify(rows) }, client);
  await unlistArtistsNotIn.run({ ids: artists.map((a) => a.id) }, client);
  // The first import also brings over what admins changed while the catalog was a file.
  if (!latest) await carryOverCatalogEdits(client);
  await insertCatalogImport.run({ hash, artists: artists.length }, client);
  return true;
}

/** The catalog from the table, read on first use and kept until the next edit. */
export function createCatalog({ source, db }: { source: CatalogSource; db: Pool }): Catalog {
  let imported: Promise<void> | undefined;
  let cached: Promise<CatalogArtist[]> | undefined;

  function ready(): Promise<void> {
    if (!imported) {
      const applying = (async () => {
        const artists = await source.getArtists();
        await withTransaction(db, (client) => applyImport(client, artists));
      })();
      // A failure isn't kept, so the next call tries the database again.
      applying.catch(() => {
        if (imported === applying) imported = undefined;
      });
      imported = applying;
    }
    return imported;
  }

  return {
    source,
    ready,
    getArtists() {
      if (!cached) {
        const loading = (async () => {
          await ready();
          return catalogFromRows(await listArtistRows.run(undefined, db));
        })();
        loading.catch(() => {
          if (cached === loading) cached = undefined;
        });
        cached = loading;
      }
      return cached;
    },
    invalidate() {
      cached = undefined;
    },
  };
}
