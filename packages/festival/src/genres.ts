/**
 * The genres an artist can have. A short fixed list rather than raw Last.fm tags, so a genre
 * filter can offer a handful of choices that each hold enough artists to fill a room. These
 * eight are what the group in the import listens to most; tags for others, like metal or
 * country, map to the nearest of them.
 *
 * `@draft/api` builds the room setting from it, so this file runs in the browser too.
 */
export const GENRES = [
  "pop",
  "rock",
  "indie",
  "hip-hop",
  "rnb",
  "electronic",
  "folk",
  "jazz",
] as const;

export type Genre = (typeof GENRES)[number];

export const GENRE_LABELS: Readonly<Record<Genre, string>> = {
  pop: "Pop",
  rock: "Rock",
  indie: "Indie",
  "hip-hop": "Hip-hop",
  rnb: "R&B",
  electronic: "Electronic",
  folk: "Folk",
  jazz: "Jazz",
};

/** A genre for people to read. One dropped from the list since, as in an edit's history, shows as stored. */
export function genreLabel(genre: string): string {
  return Object.hasOwn(GENRE_LABELS, genre) ? GENRE_LABELS[genre as Genre] : genre;
}
