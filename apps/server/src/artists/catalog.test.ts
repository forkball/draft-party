import type { Artist } from "@draft/catalog";
import type { Decade, Genre } from "@draft/festival";
import { MAX_PLAYERS, splitTiers, TIER_COUNT } from "@draft/game";
import { describe, expect, test } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { withTransaction } from "../db/transaction.ts";
import {
  applyImport,
  catalogFromRows,
  deezerCheckOf,
  createCatalog,
  importHash,
  isDeepEnough,
  maxPlayersFor,
  MIN_TIER_SIZE,
  filterArtist,
  poolFor,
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

describe("pools", () => {
  // Enough 2010s rock for a full room; 30 1980s artists, 25 of them rock, who also have a 2010s
  // track; and 30 1960s jazz artists.
  const full = MIN_TIER_SIZE * TIER_COUNT;
  const artists: Artist[] = testCatalog(full + 60).artists.map((artist, i) => ({
    ...artist,
    ...(i < full
      ? { genres: ["rock"], years: [2015, 2019] }
      : i < full + 30
        ? { genres: i < full + 25 ? ["rock"] : ["pop"], years: [1984, 2012] }
        : { genres: ["jazz"], years: [1961] }),
  }));
  const pool = (genres: Genre[], decades: Decade[]) => poolFor(artists, { genres, decades });

  test("an artist is filtered by their genres and the decades of their top tracks", () => {
    expect(filterArtist({ ...artists[full]!, genres: ["rock", "pop"] })).toEqual({
      genres: ["rock", "pop"],
      decades: [1980, 2010],
    });
    // Before the first decade a room can pick, or without years: in no decade.
    expect(filterArtist({ ...artists[0]!, years: [1957] }).decades).toEqual([]);
    expect(filterArtist({ ...artists[0]!, years: undefined }).decades).toEqual([]);
  });

  test("an admin's decades replace the ones their top tracks give", () => {
    expect(filterArtist({ ...artists[0]!, years: [1993, 1957], decades: [1960] }).decades).toEqual([
      1960,
    ]);
    const [artist] = catalogFromRows([
      row(1, { import_years: [1993, 1972], decades: [1970, 1960] }),
    ]);
    expect(artist).toMatchObject({ years: [1993, 1972], decades: [1960, 1970] });
    expect(catalogFromRows([row(1, { import_years: [1993] })])[0]).not.toHaveProperty("decades");
  });

  test("a pool is the artists in any of the genres, with a top track from any of the decades", () => {
    expect(pool([], [])).toHaveLength(full + 60);
    expect(pool(["rock"], [])).toHaveLength(full + 25);
    expect(pool(["jazz", "rock"], [])).toHaveLength(full + 55);
    expect(pool(["folk"], [])).toEqual([]);
    expect(pool([], [1980])).toHaveLength(30);
    expect(pool([], [1980, 1960])).toHaveLength(60);
    expect(pool([], [2010])).toHaveLength(full + 30);
    expect(pool(["rock"], [1980])).toHaveLength(25);
    expect(pool(["jazz"], [1980])).toEqual([]);
    expect(pool(["rock", "jazz"], [1980, 1960])).toHaveLength(55);
  });

  test("how many players a pool is enough for depends only on its size", () => {
    // 25 artists: 5 a tier, enough for 2 players. 30: 6 a tier, 3 players.
    expect(maxPlayersFor(pool(["rock"], [1980]))).toBe(2);
    expect(maxPlayersFor(pool([], [1980]))).toBe(3);
    expect(maxPlayersFor(pool([], [2010]))).toBe(MAX_PLAYERS);
    for (const size of [0, 9, 10, 19, 20, 29, 79, 80, 81, 200]) {
      const smallest = Math.min(
        ...splitTiers(testCatalog(size).artists).map((tier) => tier.length),
      );
      expect(maxPlayersFor(testCatalog(size).artists)).toBe(
        Math.min(MAX_PLAYERS, Math.floor(smallest / 2)),
      );
    }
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
    const dated = artists.map((a, i) => (i === 0 ? { ...a, years: [1984] } : a));
    expect(importHash(dated)).not.toBe(importHash(artists));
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
    const artists = testCatalog(3).artists.map((a, i) => ({
      ...a,
      deezer: 100 + i,
      ...(i === 0 && { deezer_check: "no-sample" as const }),
    }));
    expect(await apply(artists)).toBe(true);
    await db.pool.query("update artists set deezer_id = 7 where id = 'artist-2'");
    // The next import matched artist-2 again, and artist-3 to nothing.
    const next = artists.map((a, i) => (i === 2 ? { ...a, deezer: undefined } : a));
    expect(await apply(next)).toBe(true);

    // The test before left an artist-4, and artist-2 removed.
    const rows = (await table()).slice(0, 3).map((r) => ({ ...r, removed: false }));
    expect(rows.map((r) => [r.import_deezer_id, r.deezer_id, r.import_deezer_check])).toEqual([
      [100, null, "no-sample"],
      [101, 7, null],
      [null, null, null],
    ]);
    expect(rows.map(deezerCheckOf)).toEqual(["no-sample", null, "not-found"]);
    expect(catalogFromRows(rows).map((a) => a.deezer)).toEqual([100, 7, undefined]);
  });

  test("writes years", async () => {
    const artists = testCatalog(3).artists.map((a, i) =>
      i === 0 ? { ...a, years: [1984, 1986] } : a,
    );
    expect(await apply(artists)).toBe(true);
    // The tests before left an artist-4.
    const rows = (await table()).slice(0, 3).map((r) => ({ ...r, removed: false }));
    expect(rows.map((r) => r.import_years)).toEqual([[1984, 1986], [], []]);
    expect(catalogFromRows(rows).map((a) => a.years)).toEqual([[1984, 1986], undefined, undefined]);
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
