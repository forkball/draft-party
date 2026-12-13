import type { Artist } from "@draft/catalog";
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
  type ArtistRow,
} from "./catalog.ts";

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
