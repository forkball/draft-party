import type { AdminArtist } from "@draft/api";

/** What admins changed about an artist, and how the import stands, as short labels. */
export function adminChanges(artist: AdminArtist): string[] {
  const { decisions } = artist;
  return [
    decisions.tier !== null && "Pinned",
    decisions.name !== null && artist.lastfm !== null && "Renamed",
    decisions.genres !== null && "Own genres",
    // An API older than the web app (a preview against production) doesn't send it.
    decisions.decades != null && "Own decades",
    decisions.deezerId !== null &&
      (decisions.deezerId === artist.lastfm?.deezerId ? "Deezer checked" : "Own Deezer ID"),
    decisions.added && "Added",
    decisions.removed && "Removed",
    !artist.imported && !decisions.added && "Not in the import",
  ].filter((label) => label !== false);
}
