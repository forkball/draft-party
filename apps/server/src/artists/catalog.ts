import type { Artist, CatalogSource } from "@draft/catalog";
import { MAX_PLAYERS, POOL_DEPTH_PER_PLAYER, splitTiers } from "@draft/game";
import type { Pool } from "../db/pool.ts";
import { listCatalogEdits } from "../db/queries/artists.queries.ts";

/** A change an admin made by accepting a suggestion. */
export type CatalogEdit =
  | { kind: "tier"; artistId: string; tier: number }
  | { kind: "add"; artistId: string; name: string; tier: number }
  | { kind: "remove"; artistId: string };

/** The artists drafts start from: the YAML catalog with the admins' edits applied. */
export interface Catalog extends CatalogSource {
  /** The YAML catalog alone. The API checks it on boot, when the database may be down. */
  readonly base: CatalogSource;
  /** Forgets the cached catalog, after an edit. */
  invalidate(): void;
}

/** How many artists each tier needs, for a full room to start a draft. */
export const MIN_TIER_SIZE = POOL_DEPTH_PER_PLAYER * MAX_PLAYERS;

/**
 * Applies `edits`, oldest first, to `base`. Edits to an artist who isn't there (an import
 * dropped them, or they were removed) are skipped.
 *
 * Tiers come from popularity, so an artist placed in a tier gets the popularity of the
 * artist in the middle of it. That keeps them there as imports move the numbers, and keeps
 * game code reading tiers from popularity alone.
 */
export function applyCatalogEdits(
  base: readonly Artist[],
  edits: readonly CatalogEdit[],
): Artist[] {
  const original = new Map(base.map((artist) => [artist.id, artist]));
  const artists = new Map(original);
  const placed = new Map<string, number>();

  for (const edit of edits) {
    switch (edit.kind) {
      case "add": {
        // Re-adding a removed artist, or one an import has since brought in, keeps their data.
        const existing = artists.get(edit.artistId) ?? original.get(edit.artistId);
        artists.set(edit.artistId, {
          id: edit.artistId,
          name: edit.name,
          popularity: existing?.popularity ?? 1,
          genres: existing?.genres ?? [],
        });
        placed.set(edit.artistId, edit.tier);
        break;
      }
      case "tier":
        if (artists.has(edit.artistId)) placed.set(edit.artistId, edit.tier);
        break;
      case "remove":
        artists.delete(edit.artistId);
        placed.delete(edit.artistId);
        break;
    }
  }
  if (placed.size === 0) return [...artists.values()];

  const rest = [...artists.values()].filter((artist) => !placed.has(artist.id));
  const popularity = new Map(rest.map((artist) => [artist.id, artist.popularity]));
  const tiers = splitTiers(rest);
  const middleOf = (tier: number): number => {
    // Searching up from an empty tier only happens in catalogs too small to draft from.
    for (let t = tier; t >= 1; t--) {
      const ids = tiers[t - 1]!;
      if (ids.length > 0) return popularity.get(ids[Math.floor(ids.length / 2)]!)!;
    }
    return 1;
  };
  return [...artists.values()].map((artist) => {
    const tier = placed.get(artist.id);
    return tier === undefined ? artist : { ...artist, popularity: middleOf(tier) };
  });
}

/** Whether every tier has enough artists for a full room. */
export function isDeepEnough(artists: readonly Artist[]): boolean {
  return splitTiers(artists).every((tier) => tier.length >= MIN_TIER_SIZE);
}

/** An edit as the database keeps it, with the suggestion that made it. */
export type StoredCatalogEdit = CatalogEdit & { suggestionId: string };

/** Reads the edits from the database, oldest first. */
export async function loadCatalogEdits(db: Pick<Pool, "query">): Promise<StoredCatalogEdit[]> {
  const rows = await listCatalogEdits.run(undefined, db);
  return rows.map((row): StoredCatalogEdit => {
    const common = { suggestionId: row.suggestion_id, artistId: row.artist_id };
    switch (row.kind) {
      case "add":
        return { ...common, kind: "add", name: row.name!, tier: row.tier! };
      case "tier":
        return { ...common, kind: "tier", tier: row.tier! };
      case "remove":
        return { ...common, kind: "remove" };
      default:
        throw new Error(`unknown catalog edit kind ${row.kind}`);
    }
  });
}

/** The edited catalog, built on first use and kept until the next edit. */
export function createCatalog({ base, db }: { base: CatalogSource; db: Pool }): Catalog {
  let cached: Promise<Artist[]> | undefined;
  return {
    base,
    getArtists() {
      if (!cached) {
        const loading = (async () =>
          applyCatalogEdits(await base.getArtists(), await loadCatalogEdits(db)))();
        // A failure isn't cached, so the next call tries the database again.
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
