import type { Artist, CatalogSource } from "@draft/catalog";

/**
 * A catalog of `size` made-up artists, `artist-1` the most popular. 40 is enough
 * for a full room: 8 per tier.
 */
export function testCatalog(size = 40): CatalogSource & { artists: Artist[] } {
  const artists = Array.from({ length: size }, (_, i) => ({
    id: `artist-${i + 1}`,
    name: `Artist ${i + 1}`,
    popularity: size - i,
    genres: [],
  }));
  return { artists, getArtists: async () => artists };
}
