/**
 * The genres an artist can have. A short fixed list rather than raw Last.fm tags, so a genre
 * filter can offer a handful of choices that each hold enough artists to fill a room. These
 * eight are what the group in the import listens to most; tags for others, like metal or
 * country, map to the nearest of them.
 *
 * `@draft/api` builds the room setting from it, through the `@draft/catalog/genres` export, so
 * this file runs in the browser too: no imports.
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
