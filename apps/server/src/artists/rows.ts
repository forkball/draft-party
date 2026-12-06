import type { AdminDeezerCheck } from "@draft/api";
import { DECADES, isInDecade, type Decade } from "@draft/catalog";
import type { DeezerCheck } from "@draft/catalog/deezer-links";
import type { IListArtistRowsResult } from "../db/queries/artists.queries.ts";

/** An artist as the `artists` table has them: the import's fields and the admins'. */
export type ArtistRow = IListArtistRowsResult;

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
export function decadesOf(row: Pick<ArtistRow, "decades" | "import_years">): Decade[] {
  if (row.decades === null) return trackDecadesOf(row);
  return DECADES.filter((decade) => row.decades!.includes(decade));
}

/** The name players see: an admin's, or else the import's. */
export function displayName(row: Pick<ArtistRow, "name" | "lastfm_name">): string {
  // The table checks that one of them is set.
  return row.name ?? row.lastfm_name!;
}
