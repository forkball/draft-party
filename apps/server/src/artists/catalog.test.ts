import type { Artist } from "@draft/catalog";
import { splitTiers } from "@draft/game";
import { describe, expect, test } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { applyCatalogEdits, createCatalog, isDeepEnough, type CatalogEdit } from "./catalog.ts";

const tierOf = (artists: Artist[], id: string) =>
  splitTiers(artists).findIndex((ids) => ids.includes(id)) + 1;

describe("applyCatalogEdits", () => {
  const base = testCatalog(200).artists;

  test("without edits, is the catalog as it is", () => {
    expect(applyCatalogEdits(base, [])).toEqual(base);
  });

  test("puts an artist in the tier they were placed in", () => {
    const edited = applyCatalogEdits(base, [
      { kind: "tier", artistId: "artist-200", tier: 1 },
      { kind: "tier", artistId: "artist-1", tier: 3 },
    ]);
    expect(tierOf(edited, "artist-200")).toBe(1);
    expect(tierOf(edited, "artist-1")).toBe(3);
    // Everyone else keeps their place in the ranking.
    expect(edited.find((a) => a.id === "artist-2")).toEqual(base[1]);
  });

  test("keeps many artists placed in one tier there", () => {
    const edits = Array.from({ length: 15 }, (_, i): CatalogEdit => ({
      kind: "tier",
      artistId: `artist-${200 - i}`,
      tier: 1,
    }));
    const edited = applyCatalogEdits(base, edits);
    for (const edit of edits) expect(tierOf(edited, edit.artistId)).toBe(1);
  });

  test("the latest placement wins", () => {
    const edited = applyCatalogEdits(base, [
      { kind: "tier", artistId: "artist-100", tier: 1 },
      { kind: "tier", artistId: "artist-100", tier: 5 },
    ]);
    expect(tierOf(edited, "artist-100")).toBe(5);
  });

  test("adds an artist, without genres, in their tier", () => {
    const edited = applyCatalogEdits(base, [
      { kind: "add", artistId: "big-thief", name: "Big Thief", tier: 2 },
    ]);
    expect(edited).toHaveLength(201);
    expect(edited.find((a) => a.id === "big-thief")).toMatchObject({
      name: "Big Thief",
      genres: [],
    });
    expect(tierOf(edited, "big-thief")).toBe(2);
  });

  test("removes an artist, and skips later edits to them", () => {
    const edited = applyCatalogEdits(base, [
      { kind: "remove", artistId: "artist-5" },
      { kind: "tier", artistId: "artist-5", tier: 5 },
    ]);
    expect(edited).toHaveLength(199);
    expect(edited.some((a) => a.id === "artist-5")).toBe(false);
  });

  test("re-adding a removed artist keeps their data, under the new name", () => {
    const withGenres = base.map((a) =>
      a.id === "artist-5" ? { ...a, genres: ["rock" as const] } : a,
    );
    const edited = applyCatalogEdits(withGenres, [
      { kind: "remove", artistId: "artist-5" },
      { kind: "add", artistId: "artist-5", name: "Artist Five", tier: 4 },
    ]);
    expect(edited.find((a) => a.id === "artist-5")).toMatchObject({
      name: "Artist Five",
      genres: ["rock"],
    });
    expect(tierOf(edited, "artist-5")).toBe(4);
  });

  test("skips edits to an artist the catalog no longer has", () => {
    const edited = applyCatalogEdits(base, [{ kind: "tier", artistId: "gone", tier: 1 }]);
    expect(edited).toEqual(base);
  });
});

describe("isDeepEnough", () => {
  test("needs 8 artists in every tier", () => {
    expect(isDeepEnough(testCatalog(40).artists)).toBe(true);
    expect(isDeepEnough(testCatalog(39).artists)).toBe(false);
  });
});

describeWithDatabase("createCatalog", () => {
  const db = useTestDatabase();

  test("applies the edits in the database, and reloads them once invalidated", async () => {
    const catalog = createCatalog({ base: testCatalog(41), db: db.pool });
    expect(await catalog.getArtists()).toHaveLength(41);

    const {
      rows: [suggestion],
    } = await db.pool.query<{ id: string }>(
      `insert into artist_suggestions (player_id, kind, artist_id)
       values (gen_random_uuid(), 'remove', 'artist-1') returning id`,
    );
    await db.pool.query(
      "insert into catalog_edits (suggestion_id, kind, artist_id) values ($1, 'remove', 'artist-1')",
      [suggestion!.id],
    );
    // Cached until told otherwise.
    expect(await catalog.getArtists()).toHaveLength(41);

    catalog.invalidate();
    const artists = await catalog.getArtists();
    expect(artists).toHaveLength(40);
    expect(artists.some((a) => a.id === "artist-1")).toBe(false);
    expect(await catalog.base.getArtists()).toHaveLength(41);
  });
});
