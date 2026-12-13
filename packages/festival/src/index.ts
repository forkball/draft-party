// The music festival theme's vocabulary: what players pick a room's artists by, how tiers and
// genres are named, and where an artist's pages are. Runs in the browser and on the server.
export { DECADES, decadeLabel, decadeOf, decadesOf, isInDecade, type Decade } from "./decades.ts";
export { GENRE_LABELS, GENRES, genreLabel, type Genre } from "./genres.ts";
export {
  DEEZER_CHECKS,
  deezerArtistUrl,
  parseDeezerId,
  spotifySearchUrl,
  type DeezerCheck,
} from "./links.ts";
export { tierLabel } from "./tiers.ts";
