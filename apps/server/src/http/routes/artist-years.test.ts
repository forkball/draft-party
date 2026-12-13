import type { AdminArtist } from "@draft/api";
import { LookupError } from "@draft/catalog/deezer";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { ArtistLookup } from "../../artists/lookup.ts";
import { createArtistYears } from "../../artists/years.ts";
import type { Services } from "../../services.ts";
import { testCatalog } from "../../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { call, newAdmin, type TestGuest } from "../../test/http.ts";
import { createTestServices } from "../../test/services.ts";
import { buildApp } from "../app.ts";

describeWithDatabase("artist years", () => {
  // Tests change artists' Deezer pages and years: a new database and app for each.
  const db = useTestDatabase({ perTest: true });
  let services: Services;
  let app: FastifyInstance;
  let admin: TestGuest;
  const lastfm = new Map<string, ArtistLookup>();
  /** The fake lookup's years, by Deezer ID: anything else fails. */
  const years = new Map<number, number[] | Error>();
  const lookUpYears = vi.fn(async (deezerId: number) => {
    const found = years.get(deezerId);
    if (found instanceof Error) throw found;
    if (!found) throw new LookupError(`no years for ${deezerId}`, false);
    return found;
  });
  const log = { info: vi.fn(), warn: vi.fn() };

  beforeEach(async () => {
    lastfm.clear();
    years.clear();
    lookUpYears.mockClear();
    vi.mocked(log.warn).mockClear();
    services = createTestServices(
      db.url,
      {},
      {
        catalog: testCatalog(81),
        lookUpArtist: async (name) => lastfm.get(name) ?? null,
        lookUpYears,
      },
    );
    app = buildApp(services);
    admin = await newAdmin(app, db.pool, "years-admin");
    // Reading the catalog applies it to the database, so the test catalog's rows are there.
    await services.catalog.getArtists();
  });
  afterEach(async () => {
    await app.close();
    await services.close();
  });

  const yearsOf = async (id: string) =>
    (await db.pool.query("select import_years from artists where id = $1", [id])).rows[0]
      ?.import_years;
  const decadesOf = async (id: string) =>
    (await call(app, admin, "GET", "/api/admin/artists"))
      .json<{ artists: AdminArtist[] }>()
      .artists.find((artist) => artist.id === id)?.decades;

  test("an artist an admin adds gets their years, after the add", async () => {
    lastfm.set("Cameron Winter", {
      listeners: 50,
      genres: ["folk"],
      deezer: 71668762,
      deezerCheck: null,
    });
    years.set(71668762, [2024, 2024, 2025]);
    const added = await call(app, admin, "POST", "/api/admin/artists", { name: "Cameron Winter" });
    expect(added.statusCode).toBe(201);

    await services.artistYears.idle();
    expect(await yearsOf("cameron-winter")).toEqual([2024, 2024, 2025]);
    expect(await decadesOf("cameron-winter")).toEqual([2020]);
  });

  test("a catch-up fills in added artists without years, and nobody else", async () => {
    await db.pool.query(
      `insert into artists (id, name, added, tier, deezer_id) values
        ('before-years', 'Before Years', true, 5, 501),
        ('no-page', 'No Page', true, 5, null)`,
    );
    years.set(501, [1985]);
    services.artistYears.catchUp(log);
    await services.artistYears.idle();

    expect(await yearsOf("before-years")).toEqual([1985]);
    expect(lookUpYears.mock.calls).toEqual([[501]]);
  });

  test("a new Deezer page gets the artist's years again", async () => {
    years.set(399, [1997, 2000]);
    const edited = await call(app, admin, "PATCH", "/api/admin/artists/artist-1", {
      deezerId: 399,
    });
    expect(edited.statusCode).toBe(200);

    await services.artistYears.idle();
    expect(await yearsOf("artist-1")).toEqual([1997, 2000]);
  });

  test("a lookup that fails for now is tried again later, until it works", async () => {
    await db.pool.query("update artists set deezer_id = 88 where id = 'artist-3'");
    let attempts = 0;
    const lookUp = vi.fn(async () => {
      attempts++;
      if (attempts === 1) throw new LookupError("MusicBrainz: HTTP 503", true, 503);
      // No answer at all, as when MusicBrainz hangs: worth trying again too.
      if (attempts === 2) throw new DOMException("The operation timed out.", "TimeoutError");
      return [1971];
    });
    const queue = createArtistYears({
      db: db.pool,
      catalog: services.catalog,
      lookUp,
      retryLaterMs: [10, 20],
    });
    try {
      queue.refresh("artist-3", log);
      await vi.waitFor(async () => expect(await yearsOf("artist-3")).toEqual([1971]));
      expect(lookUp).toHaveBeenCalledTimes(3);
      expect(log.warn).toHaveBeenCalledWith(
        expect.objectContaining({ artistId: "artist-3", retryInMs: 20 }),
        "artist years lookup failed",
      );
    } finally {
      await queue.stop();
    }
  });

  test("a lookup that fails for good isn't tried again", async () => {
    await db.pool.query("update artists set deezer_id = 89 where id = 'artist-4'");
    const lookUp = vi.fn(async () => {
      throw new LookupError("MusicBrainz: HTTP 404", false, 404);
    });
    const queue = createArtistYears({
      db: db.pool,
      catalog: services.catalog,
      lookUp,
      retryLaterMs: [10],
    });
    try {
      queue.refresh("artist-4", log);
      await queue.idle();
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(lookUp).toHaveBeenCalledTimes(1);
      expect(log.warn).toHaveBeenCalledWith(
        expect.not.objectContaining({ retryInMs: expect.anything() }),
        "artist years lookup failed",
      );
    } finally {
      await queue.stop();
    }
  });

  test("a failed lookup is logged, and leaves the years as they were", async () => {
    years.set(77, new LookupError("Deezer is down", false));
    await db.pool.query("update artists set deezer_id = 77 where id = 'artist-2'");
    services.artistYears.refresh("artist-2", log);
    await services.artistYears.idle();

    expect(await yearsOf("artist-2")).toEqual([]);
    expect(log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ artistId: "artist-2" }),
      "artist years lookup failed",
    );
  });
});
