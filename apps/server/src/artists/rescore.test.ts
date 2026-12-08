import { expect, test, vi } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../test/database.ts";
import { withTransaction } from "../db/transaction.ts";
import { applyImport, createCatalog } from "./catalog.ts";
import { createListenerRescore } from "./rescore.ts";

const log = () => ({ info: vi.fn(), warn: vi.fn() });

describeWithDatabase("createListenerRescore", () => {
  const db = useTestDatabase();

  /** A catalog with artists added by admins before scrobbles counted, marked by the migration. */
  async function setup() {
    const catalog = createCatalog({ source: testCatalog(40), db: db.pool });
    await catalog.getArtists();
    await db.pool.query(`
      insert into artists (id, lastfm_name, name, listeners, added, listeners_stale) values
        ('cameron-winter', null, 'Cameron Winter', 51, true, true),
        ('lucy', 'Lücy', null, 40, true, true),
        ('nobody', null, 'Nobody', 30, true, true),
        ('fresh', null, 'Fresh', 900000, true, false)
      on conflict (id) do update set listeners = excluded.listeners,
        listeners_stale = excluded.listeners_stale`);
    catalog.invalidate();
    return catalog;
  }

  const row = async (id: string) =>
    (
      await db.pool.query<{ listeners: number; listeners_stale: boolean }>(
        "select listeners, listeners_stale from artists where id = $1",
        [id],
      )
    ).rows[0]!;

  test("looks marked artists up again, by Last.fm's spelling, and ranks them anew", async () => {
    const catalog = await setup();
    const before = (await catalog.getArtists()).find((a) => a.id === "cameron-winter")!;
    const lookUp = vi.fn(async (name: string) =>
      name === "Cameron Winter" ? 2_000_000 : name === "Lücy" ? 300 : 0,
    );
    const rescore = createListenerRescore({ db: db.pool, catalog, lookUp, gapMs: 0 });
    const logger = log();
    await rescore.run(logger);

    expect(lookUp.mock.calls.map(([name]) => name)).toEqual(["Cameron Winter", "Lücy", "Nobody"]);
    expect(await row("cameron-winter")).toEqual({ listeners: 2_000_000, listeners_stale: false });
    expect(await row("lucy")).toEqual({ listeners: 300, listeners_stale: false });
    // Last.fm doesn't know them: they keep what they had, and aren't asked about again.
    expect(await row("nobody")).toEqual({ listeners: 30, listeners_stale: false });
    expect(logger.warn).toHaveBeenCalledWith(
      { artistId: "nobody", name: "Nobody" },
      "artist popularity not rescored: not on Last.fm",
    );
    // Already up to date: never asked about.
    expect(await row("fresh")).toEqual({ listeners: 900000, listeners_stale: false });
    // The catalog drafts read moved them up.
    const after = (await catalog.getArtists()).find((a) => a.id === "cameron-winter")!;
    expect(after.popularity).toBe(2_000_000);
    expect(after.popularity).toBeGreaterThan(before.popularity);

    lookUp.mockClear();
    await rescore.run(log());
    expect(lookUp).not.toHaveBeenCalled();
  });

  test("keeps the mark on a failed lookup, for the next boot", async () => {
    const catalog = await setup();
    const lookUp = vi.fn(async (name: string) => {
      if (name === "Lücy") throw new Error("Last.fm is down");
      return 1000;
    });
    const logger = log();
    await createListenerRescore({ db: db.pool, catalog, lookUp, gapMs: 0 }).run(logger);
    expect(await row("lucy")).toEqual({ listeners: 40, listeners_stale: true });
    expect(await row("cameron-winter")).toEqual({ listeners: 1000, listeners_stale: false });
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ artistId: "lucy" }),
      "artist popularity rescore failed",
    );
  });

  test("without a Last.fm key, says so and leaves the marks", async () => {
    const catalog = await setup();
    const logger = log();
    await createListenerRescore({ db: db.pool, catalog, lookUp: null }).run(logger);
    expect(await row("cameron-winter")).toEqual({ listeners: 51, listeners_stale: true });
    expect(logger.warn).toHaveBeenCalledWith(
      { artists: 3 },
      "artists' popularity not rescored: LASTFM_API_KEY isn't set",
    );
  });

  test("an import of the artist clears the mark, with its own number", async () => {
    const catalog = await setup();
    await db.pool.query("update artists set listeners_stale = true where id = 'artist-1'");
    const artists = testCatalog(40).artists.map((a) =>
      a.id === "artist-1" ? { ...a, popularity: 777 } : a,
    );
    await withTransaction(db.pool, (client) => applyImport(client, artists));
    expect(await row("artist-1")).toEqual({ listeners: 777, listeners_stale: false });
    const lookUp = vi.fn(async () => 1);
    await createListenerRescore({ db: db.pool, catalog, lookUp, gapMs: 0 }).run(log());
    expect(lookUp).not.toHaveBeenCalledWith("Artist 1");
  });
});
