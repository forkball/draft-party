import { createHash } from "node:crypto";
import { inPool, type FilterArtist } from "@draft/api";
import type { Artist, CatalogSource } from "@draft/catalog";
import { DECADES, GENRES, isInDecade, type Decade, type Genre } from "@draft/festival";
import { MAX_PLAYERS, maxPlayersForPoolSize, POOL_DEPTH_PER_PLAYER, splitTiers } from "@draft/game";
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
import { decadesOf, deezerIdOf, displayName, isListed, type ArtistRow } from "./rows.ts";

export {
  decadesOf,
  deezerCheckOf,
  deezerIdOf,
  displayName,
  isListed,
  trackDecadesOf,
  type ArtistRow,
} from "./rows.ts";

/** An artist drafts start from, with the decades an admin put them in, if any. */
export interface CatalogArtist extends Artist {
  /** An admin's decades, over the ones their `years` give. */
  decades?: Decade[];
}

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

/** How many artists each tier needs, for a full room to start a draft. */
export const MIN_TIER_SIZE = POOL_DEPTH_PER_PLAYER * MAX_PLAYERS;

/** Whether every tier has enough artists for a full room, or for `players` if given. */
export function isDeepEnough(artists: readonly Artist[], players = MAX_PLAYERS): boolean {
  return maxPlayersFor(artists) >= players;
}

/** The most players a pool has enough artists for, up to `MAX_PLAYERS`. */
export function maxPlayersFor(artists: readonly Artist[]): number {
  return maxPlayersForPoolSize(artists.length);
}

/** What a room's pool is drawn from. Empty lists mean any genre, or any decade. */
export interface PoolFilter {
  genres: readonly Genre[];
  decades: readonly Decade[];
}

/**
 * An artist as a room filters them: their genres, and the decades an admin put them in, or
 * else those their top tracks are from.
 */
export function filterArtist(artist: CatalogArtist): FilterArtist {
  return {
    genres: artist.genres,
    decades: artist.decades ?? DECADES.filter((decade) => isInDecade(artist.years, decade)),
  };
}

/**
 * The artists a room drafts from: those with any of its genres and a top track from any of its
 * decades, so 1980s and rock is 80s rock. Tiers are split within this pool, so a jazz room's
 * headliners are the biggest jazz acts, not whichever jazz acts make the whole catalog's top
 * fifth. The room settings count pools the same way, with `inPool`, from `filterArtist`.
 */
export function poolFor(catalog: readonly CatalogArtist[], filter: PoolFilter): CatalogArtist[] {
  return catalog.filter((artist) => inPool(filterArtist(artist), filter));
}

/** Whether a genre is on the list. One can drop off it after an import or an edit used it. */
export const isGenre = (genre: string): genre is Genre =>
  (GENRES as readonly string[]).includes(genre);

/** Each artist's tier, as a draft would split the catalog. */
export function tierById(artists: readonly Artist[]): Map<string, number> {
  return new Map(splitTiers(artists).flatMap((ids, i) => ids.map((id) => [id, i + 1] as const)));
}

/**
 * The catalog from the table's rows: the listed artists, with admins' names, genres and
 * decades over the import's, most popular first.
 *
 * Tiers come from popularity, so an artist pinned to a tier gets the popularity of the
 * artist in the middle of it. That keeps them there as imports move the numbers, and keeps
 * game code reading tiers from popularity alone.
 */
export function catalogFromRows(rows: readonly ArtistRow[]): CatalogArtist[] {
  const listed = rows.filter(isListed);
  const artist = (row: ArtistRow, popularity: number): CatalogArtist => {
    const deezer = deezerIdOf(row);
    return {
      id: row.id,
      name: displayName(row),
      popularity,
      // A genre dropped from the list since is left out.
      genres: (row.genres ?? row.lastfm_genres).filter(isGenre),
      ...(deezer !== null && { deezer }),
      ...(row.import_years.length > 0 && { years: row.import_years }),
      ...(row.decades !== null && { decades: decadesOf(row) }),
    };
  };

  // An added artist always has a tier, so the 1 is only for rows edited by hand.
  const rest = listed
    .filter((row) => row.tier === null)
    .map((row) => artist(row, row.listeners ?? 1));
  const popularity = new Map(rest.map((a) => [a.id, a.popularity]));
  const tiers = splitTiers(rest);
  const middleOf = (tier: number): number => {
    // Searching up from an empty tier only happens in catalogs too small to draft from.
    for (let t = tier; t >= 1; t--) {
      const ids = tiers[t - 1]!;
      if (ids.length > 0) return popularity.get(ids[Math.floor(ids.length / 2)]!)!;
    }
    return 1;
  };
  const pinned = listed
    .filter((row) => row.tier !== null)
    .map((row) => artist(row, middleOf(row.tier!)));

  return [...rest, ...pinned].sort(
    (a, b) => b.popularity - a.popularity || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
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
