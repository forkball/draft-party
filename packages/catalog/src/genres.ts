/**
 * The genres an artist can have. A short fixed list rather than raw Last.fm tags, so a genre
 * filter can offer a handful of choices that each hold enough artists to fill a room.
 */
export const GENRES = [
  "pop",
  "rock",
  "indie",
  "hip-hop",
  "rnb",
  "electronic",
  "metal",
  "punk",
  "folk",
  "country",
  "jazz",
  "latin",
  "k-pop",
] as const;

export type Genre = (typeof GENRES)[number];
