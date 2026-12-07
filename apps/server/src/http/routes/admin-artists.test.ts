import type {
  AdminArtist,
  AdminArtistsResponse,
  ArtistEditView,
  AuthResponse,
  CatalogArtist,
} from "@draft/api";
import { GENRES } from "@draft/festival";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import type { ArtistLookup } from "../../artists/lookup.ts";
import { testCatalog } from "../../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { buildTestApp, call, newGuest, type TestGuest } from "../../test/http.ts";

describeWithDatabase("admin routes: editing artists", () => {
  const db = useTestDatabase();
  /** What the fake Last.fm knows, by name: anyone else, it doesn't know. */
  const lastfm = new Map<string, ArtistLookup>();
  let app: FastifyInstance;
  let admin: TestGuest;

  beforeAll(async () => {
    // 81 artists: one removal leaves 16 per tier, the least a full room needs.
    const catalog = testCatalog(81);
    catalog.artists[0]!.deezer = 892;
    catalog.artists[76]!.deezer = 77;
    catalog.artists[74]!.deezer = 75;
    catalog.artists[74]!.deezer_check = "shared-name";
    // A compilation's date puts them in the 1990s too.
    catalog.artists[29]!.years = [1993, 1972, 1969, 1957];
    app = buildTestApp(
      db.url,
      {},
      { catalog, lookUpArtist: async (name) => lastfm.get(name) ?? null },
    );
    const guest = await newGuest(app);
    const response = await call(app, guest, "POST", "/api/auth/sign-up", {
      username: "artist-admin",
      email: "artist-admin@example.com",
      password: "a test password",
    });
    admin = { ...guest, token: response.json<AuthResponse>().token };
    await db.pool.query("update accounts set is_admin = true where player_id = $1", [
      guest.playerId,
    ]);
  });
  afterAll(() => app.close());

  const list = async () =>
    (await call(app, admin, "GET", "/api/admin/artists")).json<AdminArtistsResponse>();
  const edit = (id: string, body: object) =>
    call(app, admin, "PATCH", `/api/admin/artists/${id}`, body);
  const history = async (id: string) =>
    (await call(app, admin, "GET", `/api/admin/artists/${id}/edits`)).json<ArtistEditView[]>();
  const tierOf = async (id: string) =>
    (await call(app, null, "GET", "/api/artists"))
      .json<CatalogArtist[]>()
      .find((artist) => artist.id === id)?.tier;

  describe("who can edit", () => {
    test("only admins", async () => {
      const guest = await newGuest(app);
      expect((await call(app, guest, "GET", "/api/admin/artists")).json().error.code).toBe(
        "not_signed_in",
      );
      const patched = await call(app, guest, "PATCH", "/api/admin/artists/artist-1", { tier: 1 });
      expect(patched.statusCode).toBe(403);
      expect(await tierOf("artist-1")).toBe(1);
    });
  });

  test("lists every artist with the import's data and the admins' decisions", async () => {
    const { artists, genres } = await list();
    expect(genres).toEqual([...GENRES]);
    expect(artists).toHaveLength(81);
    expect(artists[0]).toEqual({
      id: "artist-1",
      name: "Artist 1",
      genres: [],
      tier: 1,
      deezerId: 892,
      deezerCheck: null,
      listeners: 81,
      decades: [],
      trackDecades: [],
      imported: true,
      lastfm: { name: "Artist 1", listeners: 81, genres: [], deezerId: 892 },
      decisions: {
        name: null,
        genres: null,
        decades: null,
        tier: null,
        deezerId: null,
        added: false,
        removed: false,
      },
    });
  });

  test("pins an artist to a tier, and lets their listeners decide again", async () => {
    const pinned = await edit("artist-81", { tier: 1 });
    expect(pinned.statusCode).toBe(200);
    expect(pinned.json<AdminArtist>()).toMatchObject({ tier: 1, decisions: { tier: 1 } });
    expect(await tierOf("artist-81")).toBe(1);

    await edit("artist-81", { tier: null });
    expect(await tierOf("artist-81")).toBe(5);
  });

  test("renames an artist, unless another in the catalog has the name", async () => {
    const renamed = await edit("artist-80", { name: "Artist Eighty" });
    expect(renamed.json<AdminArtist>()).toMatchObject({
      name: "Artist Eighty",
      decisions: { name: "Artist Eighty" },
    });

    const clash = await edit("artist-80", { name: "artist 2" });
    expect(clash.statusCode).toBe(409);
    expect(clash.json().error.code).toBe("artist_exists");

    // Even the import's own name is kept as theirs, so a later import can't change it.
    const back = await edit("artist-80", { name: "Artist 80" });
    expect(back.json<AdminArtist>().decisions.name).toBe("Artist 80");
  });

  test("sets genres from the list, and puts back the import's", async () => {
    const set = await edit("artist-79", { genres: ["rock", "jazz"] });
    expect(set.json<AdminArtist>()).toMatchObject({
      genres: ["rock", "jazz"],
      decisions: { genres: ["rock", "jazz"] },
    });

    for (const genres of [["polka"], ["rock", "rock"]]) {
      const refused = await edit("artist-79", { genres });
      expect(refused.statusCode).toBe(400);
      expect(refused.json().error.message).toMatch(/from the list/);
    }

    const cleared = await edit("artist-79", { genres: null });
    expect(cleared.json<AdminArtist>()).toMatchObject({ genres: [], decisions: { genres: null } });
  });

  test("sets decades over their top tracks', and lets the tracks decide again", async () => {
    const decadesOf = async () =>
      (await list()).artists.find((artist) => artist.id === "artist-30")!.decades;
    const filtered = async () =>
      (await call(app, null, "GET", "/api/filters"))
        .json<{ artists: { decades: number[] }[] }>()
        .artists.filter((artist) => artist.decades.includes(1990)).length;
    expect(await decadesOf()).toEqual([1960, 1970, 1990]);
    expect(await filtered()).toBe(1);

    // In the order of the list, whatever order they're sent in.
    const set = await edit("artist-30", { decades: [1970, 1960] });
    expect(set.statusCode).toBe(200);
    expect(set.json<AdminArtist>()).toMatchObject({
      decades: [1960, 1970],
      trackDecades: [1960, 1970, 1990],
      decisions: { decades: [1960, 1970] },
    });
    expect(await filtered()).toBe(0);
    expect((await history("artist-30"))[0]!.changes).toEqual([
      { field: "decades", before: null, after: [1960, 1970] },
    ]);

    for (const decades of [[], [1950], [1985]]) {
      expect((await edit("artist-30", { decades })).statusCode).toBe(400);
    }

    const back = await edit("artist-30", { decades: null });
    expect(back.json<AdminArtist>()).toMatchObject({
      decades: [1960, 1970, 1990],
      decisions: { decades: null },
    });
    expect(await filtered()).toBe(1);
  });

  test("sets a Deezer ID over the import's, and puts the import's back", async () => {
    const set = await edit("artist-77", { deezerId: 399 });
    expect(set.statusCode).toBe(200);
    expect(set.json<AdminArtist>()).toMatchObject({
      deezerId: 399,
      lastfm: { deezerId: 77 },
      decisions: { deezerId: 399 },
    });

    const back = await edit("artist-77", { deezerId: null });
    expect(back.json<AdminArtist>()).toMatchObject({ deezerId: 77, decisions: { deezerId: null } });

    // An artist the import matched to nothing can get one too.
    const unmatched = await edit("artist-76", { deezerId: 1182 });
    expect(unmatched.json<AdminArtist>()).toMatchObject({
      deezerId: 1182,
      decisions: { deezerId: 1182 },
    });
    const cleared = await edit("artist-76", { deezerId: null });
    expect(cleared.json<AdminArtist>()).toMatchObject({
      deezerId: null,
      decisions: { deezerId: null },
    });

    for (const deezerId of [0, -3, 1.5, "399"]) {
      expect((await edit("artist-76", { deezerId } as never)).statusCode).toBe(400);
    }

    const [latest] = await history("artist-76");
    expect(latest!.changes).toEqual([{ field: "deezerId", before: 1182, after: null }]);
  });

  test("lists the Deezer pages to check, until an admin confirms or fixes them", async () => {
    const checks = async () =>
      Object.fromEntries(
        (await list()).artists
          .filter((a) => a.deezerCheck !== null)
          .map((a) => [a.id, a.deezerCheck]),
      );
    // artist-75 shares a name; the rest of the test catalog has no Deezer page.
    expect((await checks())["artist-75"]).toBe("shared-name");
    expect((await checks())["artist-2"]).toBe("not-found");
    expect((await checks())["artist-1"]).toBeUndefined();

    // Confirming keeps the import's ID as the admin's: a later import can't change it.
    const confirmed = await edit("artist-75", { deezerId: 75 });
    expect(confirmed.json<AdminArtist>()).toMatchObject({
      deezerId: 75,
      deezerCheck: null,
      decisions: { deezerId: 75 },
    });
    await edit("artist-2", { deezerId: 1182 });
    expect(await checks()).not.toHaveProperty("artist-75");
    expect(await checks()).not.toHaveProperty("artist-2");

    // Undoing the confirmation puts them back on the list.
    await edit("artist-75", { deezerId: null });
    expect((await checks())["artist-75"]).toBe("shared-name");
  });

  test("takes an artist out of the catalog and back, unless a tier would be too small", async () => {
    const out = await edit("artist-40", { listed: false });
    expect(out.json<AdminArtist>()).toMatchObject({ tier: null, decisions: { removed: true } });
    expect(await tierOf("artist-40")).toBeUndefined();

    const tooSmall = await edit("artist-41", { listed: false });
    expect(tooSmall.statusCode).toBe(409);
    expect(tooSmall.json().error.code).toBe("catalog_too_small");

    await edit("artist-40", { listed: true });
    expect(await tierOf("artist-40")).toBeDefined();
  });

  test("puts back an artist the import dropped, as added", async () => {
    await db.pool.query("update artists set imported = false where id = 'artist-60'");
    // A catalog edit invalidates the cached catalog, so this one drops them.
    await edit("artist-1", { tier: 1 });
    expect((await list()).artists.find((a) => a.id === "artist-60")).toMatchObject({
      tier: null,
      imported: false,
    });

    const back = await edit("artist-60", { listed: true });
    expect(back.json<AdminArtist>()).toMatchObject({ decisions: { added: true } });
    expect(await tierOf("artist-60")).toBeDefined();
  });

  test("adds an artist in a tier", async () => {
    const added = await call(app, admin, "POST", "/api/admin/artists", {
      name: "Big Thief",
      tier: 2,
    });
    expect(added.statusCode).toBe(201);
    expect(added.json<AdminArtist>()).toMatchObject({
      id: "big-thief",
      name: "Big Thief",
      tier: 2,
      lastfm: null,
      decisions: { name: "Big Thief", tier: 2, added: true },
    });

    const again = await call(app, admin, "POST", "/api/admin/artists", {
      name: "big thief",
      tier: 1,
    });
    expect(again.json().error.code).toBe("artist_exists");

    // With no listener count to rank them, they keep a tier.
    const unpinned = await edit("big-thief", { tier: null });
    expect(unpinned.statusCode).toBe(409);
    expect(unpinned.json().error.code).toBe("tier_required");
  });

  test("adds an artist Last.fm knows without a tier: their listeners set it", async () => {
    lastfm.set("Cameron Winter", {
      listeners: 51,
      genres: ["folk", "indie"],
      deezer: 1182,
      deezerCheck: "shared-name",
    });
    const added = await call(app, admin, "POST", "/api/admin/artists", { name: "Cameron Winter" });
    expect(added.statusCode).toBe(201);
    // In a tier by their listeners, with none pinned.
    expect(added.json<AdminArtist>()).toMatchObject({
      id: "cameron-winter",
      name: "Cameron Winter",
      genres: ["folk", "indie"],
      tier: expect.any(Number),
      deezerId: 1182,
      deezerCheck: "shared-name",
      listeners: 51,
      decisions: { tier: null, added: true },
    });

    // A link to their Last.fm page adds them by the name in it.
    lastfm.set("Lücy", {
      listeners: 40,
      genres: ["indie", "pop"],
      deezer: 330213311,
      deezerCheck: null,
    });
    const linked = await call(app, admin, "POST", "/api/admin/artists", {
      name: "https://www.last.fm/music/L%C3%BCcy",
    });
    expect(linked.statusCode).toBe(201);
    expect(linked.json<AdminArtist>()).toMatchObject({
      id: "lucy",
      name: "Lücy",
      deezerId: 330213311,
    });

    // Last.fm doesn't know this one, so a tier is still needed.
    const unknown = await call(app, admin, "POST", "/api/admin/artists", { name: "Nobody Knows" });
    expect(unknown.statusCode).toBe(409);
    expect(unknown.json().error.code).toBe("tier_required");
  });

  test("lists an artist's edits, newest first, with who made them", async () => {
    await edit("artist-78", { tier: 2 });
    await edit("artist-78", { tier: 3, name: "Seventy-Eight" });

    const edits = await history("artist-78");
    expect(edits).toEqual([
      {
        id: expect.any(Number),
        createdAt: expect.any(String),
        by: "artist-admin",
        suggestionId: null,
        isUndo: false,
        undone: false,
        changes: [
          { field: "name", before: null, after: "Seventy-Eight" },
          { field: "tier", before: 2, after: 3 },
        ],
      },
      expect.objectContaining({ changes: [{ field: "tier", before: null, after: 2 }] }),
    ]);

    const missing = await call(app, admin, "GET", "/api/admin/artists/nobody/edits");
    expect(missing.statusCode).toBe(404);
  });

  test("rejects an empty edit", async () => {
    const response = await edit("artist-1", {});
    expect(response.statusCode).toBe(400);
    expect(response.json().error.code).toBe("validation_failed");
  });
});
