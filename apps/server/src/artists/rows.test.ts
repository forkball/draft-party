import type { Artist } from "@draft/catalog";
import { splitTiers } from "@draft/game";
import { describe, expect, test } from "vitest";
import { catalogFromRows, type ArtistRow } from "./rows.ts";

const tierOf = (artists: Artist[], id: string) =>
  splitTiers(artists).findIndex((ids) => ids.includes(id)) + 1;

/** An imported artist's row, with no admin decisions. */
function row(i: number, overrides: Partial<ArtistRow> = {}): ArtistRow {
  return {
    id: `artist-${i}`,
    lastfm_name: `Artist ${i}`,
    listeners: 1000 - i,
    lastfm_genres: [],
    import_deezer_id: null,
    import_deezer_check: null,
    imported: true,
    import_years: [],
    name: null,
    genres: null,
    decades: null,
    tier: null,
    deezer_id: null,
    added: false,
    removed: false,
    ...overrides,
  };
}

const rows = (count: number) => Array.from({ length: count }, (_, i) => row(i + 1));

describe("catalogFromRows", () => {
  test("lists imported artists, most popular first, with listeners as popularity", () => {
    expect(catalogFromRows([row(2), row(1)])).toEqual([
      { id: "artist-1", name: "Artist 1", popularity: 999, genres: [] },
      { id: "artist-2", name: "Artist 2", popularity: 998, genres: [] },
    ]);
  });

  test("leaves out removed artists, and ones the import dropped unless an admin added them", () => {
    const listed = catalogFromRows([
      row(1, { removed: true }),
      row(2, { imported: false }),
      row(3, { imported: false, added: true, tier: 1 }),
      row(4, { added: true, removed: true, tier: 1 }),
      row(5),
    ]).map((a) => a.id);
    expect(listed).toEqual(["artist-3", "artist-5"]);
  });

  test("uses an admin's name and genres over the import's, without genres off the list", () => {
    const [artist] = catalogFromRows([
      row(1, { lastfm_genres: ["rock"], name: "Artist One", genres: ["jazz", "metal"] }),
    ]);
    expect(artist).toMatchObject({ name: "Artist One", genres: ["jazz"] });
    expect(catalogFromRows([row(1, { lastfm_genres: ["rock", "k-pop"] })])[0]!.genres).toEqual([
      "rock",
    ]);
  });

  test("puts a pinned artist in their tier, and everyone else keeps their place", () => {
    const all = rows(200);
    all[199] = row(200, { tier: 1 });
    all[0] = row(1, { tier: 3 });
    const catalog = catalogFromRows(all);
    expect(tierOf(catalog, "artist-200")).toBe(1);
    expect(tierOf(catalog, "artist-1")).toBe(3);
    expect(catalog.find((a) => a.id === "artist-2")!.popularity).toBe(998);
  });

  test("keeps many artists pinned to one tier there", () => {
    const all = rows(200).map((r, i) => (i >= 185 ? { ...r, tier: 1 } : r));
    const catalog = catalogFromRows(all);
    for (const r of all.slice(185)) expect(tierOf(catalog, r.id)).toBe(1);
  });

  test("keeps an admin's decades, sorted, and has none without them", () => {
    const [artist] = catalogFromRows([
      row(1, { import_years: [1993, 1972], decades: [1970, 1960] }),
    ]);
    expect(artist).toMatchObject({ years: [1993, 1972], decades: [1960, 1970] });
    expect(catalogFromRows([row(1, { import_years: [1993] })])[0]).not.toHaveProperty("decades");
  });
});
