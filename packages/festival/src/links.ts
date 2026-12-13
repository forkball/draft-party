// Links to an artist on streaming services: Deezer pages, which the admin page reads and the
// catalog's backfill writes, and Spotify searches, for lineups.

/**
 * Why the backfill wasn't sure of an artist's Deezer page, for an admin to check:
 * - `shared-name`: other Deezer artists have the name, and it took the one with the most fans.
 * - `no-sample`: their page has no sample to play.
 */
export const DEEZER_CHECKS = ["shared-name", "no-sample"] as const;
export type DeezerCheck = (typeof DEEZER_CHECKS)[number];

/** An artist's page on Deezer. */
export const deezerArtistUrl = (id: number) => `https://www.deezer.com/artist/${id}`;

const ARTIST_LINK =
  /^(?:https?:\/\/)?(?:www\.)?deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?artist\/(\d+)\/?(?:[?#].*)?$/i;

/**
 * The Deezer artist ID in a link to the artist's page, with or without a language
 * (`deezer.com/en/artist/399`), or in the ID itself. Undefined when there's none, as for a
 * track's link, or a `link.deezer.com` share link, which only Deezer can resolve.
 */
export function parseDeezerId(text: string): number | undefined {
  const trimmed = text.trim();
  const match = /^(\d+)$/.exec(trimmed) ?? ARTIST_LINK.exec(trimmed);
  const id = match ? Number(match[1]) : NaN;
  return Number.isSafeInteger(id) && id > 0 ? id : undefined;
}

/** A search for the artist on Spotify, which needs no ID to find them. */
export const spotifySearchUrl = (name: string) =>
  `https://open.spotify.com/search/${encodeURIComponent(name)}`;
