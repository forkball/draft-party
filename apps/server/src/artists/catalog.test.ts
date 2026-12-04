import { createHash } from "node:crypto";
import type { Artist } from "@draft/catalog";
import { MAX_PLAYERS, splitTiers, TIER_COUNT } from "@draft/game";
import { describe, expect, test } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { withTransaction } from "../db/transaction.ts";
import {
  applyImport,
  catalogFromRows,
  createCatalog,
  importHash,
  isDeepEnough,
  maxPlayersFor,
  MIN_TIER_SIZE,
  poolFor,
  roomGenres,
  type ArtistRow,
} from "./catalog.ts";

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
    imported: true,
    name: null,
    genres: null,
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
});

describe("isDeepEnough", () => {
  test(`needs ${MIN_TIER_SIZE} artists in every tier for a full room`, () => {
    expect(isDeepEnough(testCatalog(MIN_TIER_SIZE * TIER_COUNT).artists)).toBe(true);
    expect(isDeepEnough(testCatalog(MIN_TIER_SIZE * TIER_COUNT - 1).artists)).toBe(false);
  });

  test("a smaller room needs fewer artists", () => {
    expect(isDeepEnough(testCatalog(20).artists, 2)).toBe(true);
    expect(isDeepEnough(testCatalog(19).artists, 2)).toBe(false);
  });
});

describe("maxPlayersFor", () => {
  test("is how many players the smallest tier has 2 artists each for, up to the cap", () => {
    expect(maxPlayersFor(testCatalog(30).artists)).toBe(3);
    expect(maxPlayersFor(testCatalog(39).artists)).toBe(3);
    expect(maxPlayersFor(testCatalog(40).artists)).toBe(4);
    expect(maxPlayersFor(testCatalog(MIN_TIER_SIZE * TIER_COUNT * 2).artists)).toBe(MAX_PLAYERS);
    expect(maxPlayersFor([])).toBe(0);
  });
});

describe("room genres", () => {
  // Enough rock for a full room, 28 jazz, and 2 artists who are both.
  const full = MIN_TIER_SIZE * TIER_COUNT;
  const artists: Artist[] = testCatalog(full + 30).artists.map((artist, i) => ({
    ...artist,
    genres: i < full ? ["rock"] : i < full + 28 ? ["jazz"] : ["jazz", "rock"],
  }));

  test("a pool is the artists with any of the genres, or everyone with none", () => {
    expect(poolFor(artists, [])).toHaveLength(full + 30);
    expect(poolFor(artists, ["rock"])).toHaveLength(full + 2);
    expect(poolFor(artists, ["jazz", "rock"])).toHaveLength(full + 30);
    expect(poolFor(artists, ["folk"])).toEqual([]);
  });

  test("each genre comes with the most players it has enough artists for", () => {
    // Jazz has 30 artists: 6 a tier, enough for 3 players.
    expect(roomGenres(artists)).toEqual(
      new Map([
        ["rock", MAX_PLAYERS],
        ["jazz", 3],
      ]),
    );
  });

  test("a genre without enough artists for 2 players isn't offered", () => {
    // 19 jazz artists: one tier has only 3.
    expect(roomGenres(artists.slice(0, full + 19))).toEqual(new Map([["rock", MAX_PLAYERS]]));
  });
});

describe("importHash", () => {
  test("is the same whatever the order, and changes with any field", () => {
    const artists = testCatalog(3).artists;
    expect(importHash([...artists].reverse())).toBe(importHash(artists));
    const renamed = artists.map((a, i) => (i === 0 ? { ...a, name: "Someone" } : a));
    expect(importHash(renamed)).not.toBe(importHash(artists));
    const matched = artists.map((a, i) => (i === 0 ? { ...a, deezer: 399 } : a));
    expect(importHash(matched)).not.toBe(importHash(artists));
  });

  test("is the same as before Deezer IDs for a file without any", () => {
    const artists = testCatalog(3).artists;
    expect(importHash(artists)).toBe(
      createHash("sha256")
        .update(JSON.stringify(artists.map((a) => [a.id, a.name, a.popularity, a.genres])))
        .digest("hex"),
    );
  });
});

describeWithDatabase("applyImport", () => {
  const db = useTestDatabase();
  const apply = (artists: Artist[]) =>
    withTransaction(db.pool, (client) => applyImport(client, artists));
  const table = async () =>
    (await db.pool.query<ArtistRow>("select * from artists order by id")).rows;

  test("writes the import, skips it the second time, and keeps admins' decisions", async () => {
    const first = testCatalog(3).artists;
    expect(await apply(first)).toBe(true);
    expect(await apply(first)).toBe(false);
    expect(await table()).toHaveLength(3);

    await db.pool.query(
      "update artists set name = 'Admin Name', tier = 1, removed = true where id = 'artist-2'",
    );
    // The next import: new numbers for artist-2, artist-3 gone, artist-4 new.
    const next = [
      first[0]!,
      { ...first[1]!, name: "New Name", popularity: 50, genres: ["rock" as const] },
      { id: "artist-4", name: "Artist 4", popularity: 1, genres: [] },
    ];
    expect(await apply(next)).toBe(true);

    const byId = new Map((await table()).map((r) => [r.id, r]));
    expect(byId.get("artist-2")).toMatchObject({
      lastfm_name: "New Name",
      listeners: 50,
      lastfm_genres: ["rock"],
      name: "Admin Name",
      tier: 1,
      removed: true,
    });
    // Out of the import, but never deleted.
    expect(byId.get("artist-3")).toMatchObject({ imported: false });
    expect(byId.get("artist-4")).toMatchObject({ imported: true });
  });

  test("writes Deezer IDs, under an admin's", async () => {
    const artists = testCatalog(3).artists.map((a, i) => ({ ...a, deezer: 100 + i }));
    expect(await apply(artists)).toBe(true);
    await db.pool.query("update artists set deezer_id = 7 where id = 'artist-2'");
    // The next import matched artist-2 again, and artist-3 to nothing.
    const next = artists.map((a, i) => (i === 2 ? { ...a, deezer: undefined } : a));
    expect(await apply(next)).toBe(true);

    // The test before left an artist-4, and artist-2 removed.
    const rows = (await table()).slice(0, 3).map((r) => ({ ...r, removed: false }));
    expect(rows.map((r) => [r.import_deezer_id, r.deezer_id])).toEqual([
      [100, null],
      [101, 7],
      [null, null],
    ]);
    expect(catalogFromRows(rows).map((a) => a.deezer)).toEqual([100, 7, undefined]);
  });
});

describeWithDatabase("applyImport: the first one", () => {
  const db = useTestDatabase();

  test("carries over the edits admins made while the catalog was a file", async () => {
    const suggest = async (kind: string, artistId: string | null, name: string | null) => {
      const { rows } = await db.pool.query<{ id: string }>(
        `insert into artist_suggestions (player_id, kind, artist_id, artist_name, suggested_tier, status)
         values (gen_random_uuid(), $1, $2, $3, 1, 'accepted') returning id`,
        [kind, artistId, name],
      );
      return rows[0]!.id;
    };
    const edit = (suggestionId: string, kind: string, artistId: string, name?: string) =>
      db.pool.query(
        `insert into catalog_edits (suggestion_id, kind, artist_id, name, tier)
         values ($1, $2, $3, $4, $5)`,
        [suggestionId, kind, artistId, name ?? null, kind === "remove" ? null : 1],
      );
    const moved = await suggest("tier", "artist-40", "Artist 40");
    await edit(moved, "tier", "artist-40");
    const removed = await suggest("remove", "artist-2", "Artist 2");
    await edit(removed, "remove", "artist-2");
    const added = await suggest("add", null, "Big Thief");
    await edit(added, "add", "big-thief", "Big Thief");
    // Moved while the catalog had them, and gone from the file since.
    const gone = await suggest("tier", "gone", "Gone Artist");
    await edit(gone, "tier", "gone");

    const catalog = createCatalog({ source: testCatalog(40), db: db.pool });
    const artists = await catalog.getArtists();
    expect(tierOf(artists, "artist-40")).toBe(1);
    expect(artists.some((a) => a.id === "artist-2")).toBe(false);
    expect(artists.find((a) => a.id === "big-thief")).toMatchObject({ name: "Big Thief" });
    expect(tierOf(artists, "big-thief")).toBe(1);
    expect(artists.some((a) => a.id === "gone")).toBe(false);

    const { rows: edits } = await db.pool.query(
      "select artist_id, suggestion_id, player_id, changes from artist_edits order by id",
    );
    expect(edits).toEqual([
      {
        artist_id: "artist-40",
        suggestion_id: moved,
        player_id: null,
        changes: { tier: [null, 1] },
      },
      {
        artist_id: "artist-2",
        suggestion_id: removed,
        player_id: null,
        changes: { removed: [false, true] },
      },
      {
        artist_id: "big-thief",
        suggestion_id: added,
        player_id: null,
        changes: { tier: [null, 1], added: [false, true] },
      },
      { artist_id: "gone", suggestion_id: gone, player_id: null, changes: { tier: [null, 1] } },
    ]);
    const { rows: goneRows } = await db.pool.query(
      "select lastfm_name, imported from artists where id = 'gone'",
    );
    expect(goneRows).toEqual([{ lastfm_name: "Gone Artist", imported: false }]);
  });
});

describeWithDatabase("createCatalog", () => {
  const db = useTestDatabase();

  test("reads the table, and reloads it once invalidated", async () => {
    const catalog = createCatalog({ source: testCatalog(41), db: db.pool });
    expect(await catalog.getArtists()).toHaveLength(41);

    await db.pool.query("update artists set removed = true where id = 'artist-1'");
    // Cached until told otherwise.
    expect(await catalog.getArtists()).toHaveLength(41);

    catalog.invalidate();
    const artists = await catalog.getArtists();
    expect(artists).toHaveLength(40);
    expect(artists.some((a) => a.id === "artist-1")).toBe(false);
    expect(await catalog.source.getArtists()).toHaveLength(41);
  });
});
