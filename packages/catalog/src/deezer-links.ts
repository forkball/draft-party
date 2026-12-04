// Deezer artist IDs and links. Runs in the browser too, so it imports nothing.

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
