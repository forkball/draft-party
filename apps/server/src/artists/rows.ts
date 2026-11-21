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

/** The name players see: an admin's, or else the import's. */
export function displayName(row: Pick<ArtistRow, "name" | "lastfm_name">): string {
  // The table checks that one of them is set.
  return row.name ?? row.lastfm_name!;
}
