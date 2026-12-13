import { isGenre, type AdminDeezerCheck } from "@draft/api";
import type { Artist } from "@draft/catalog";
import { DECADES, isInDecade, type Decade, type DeezerCheck } from "@draft/festival";
import { splitTiers } from "@draft/game";
import type { IListArtistRowsResult } from "../db/queries/artists.queries.ts";

/** An artist as the `artists` table has them: the import's fields and the admins'. */
export type ArtistRow = IListArtistRowsResult;

/** An artist drafts start from, with the decades an admin put them in, if any. */
export interface CatalogArtist extends Artist {
  /** An admin's decades, over the ones their `years` give. */
  decades?: Decade[];
}

/**
 * Whether an artist is in the catalog: the latest import has them or an admin added them,
 * and no admin removed them.
 */
export function isListed(row: Pick<ArtistRow, "imported" | "added" | "removed">): boolean {
  return !row.removed && (row.imported || row.added);
}

/** The Deezer ID their samples come from: an admin's, or else the import's. */
export function deezerIdOf(row: Pick<ArtistRow, "deezer_id" | "import_deezer_id">): number | null {
  return row.deezer_id ?? row.import_deezer_id;
}

/**
 * Why an admin should check an artist's Deezer page: the backfill's reason, or that there's
 * none. Null once an admin has set or confirmed one.
 */
export function deezerCheckOf(
  row: Pick<ArtistRow, "deezer_id" | "import_deezer_id" | "import_deezer_check">,
): AdminDeezerCheck | null {
  if (row.deezer_id !== null) return null;
  if (row.import_deezer_id === null) return "not-found";
  return row.import_deezer_check as DeezerCheck | null;
}

/** The decades their top tracks first came out in. */
export function trackDecadesOf(row: Pick<ArtistRow, "import_years">): Decade[] {
  return DECADES.filter((decade) => isInDecade(row.import_years, decade));
}

/**
 * The decades rooms find them in: an admin's, or else their top tracks'. A decade dropped from
 * the list since is left out.
 */
export function roomDecadesOf(row: Pick<ArtistRow, "decades" | "import_years">): Decade[] {
  if (row.decades === null) return trackDecadesOf(row);
  return DECADES.filter((decade) => row.decades!.includes(decade));
}

/** The name players see: an admin's, or else the import's. */
export function displayName(row: Pick<ArtistRow, "name" | "lastfm_name">): string {
  // The table checks that one of them is set.
  return row.name ?? row.lastfm_name!;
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
      ...(row.decades !== null && { decades: roomDecadesOf(row) }),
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
