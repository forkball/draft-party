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

/** The name players see: an admin's, or else the import's. */
export function displayName(row: Pick<ArtistRow, "name" | "lastfm_name">): string {
  // The table checks that one of them is set.
  return row.name ?? row.lastfm_name!;
}
