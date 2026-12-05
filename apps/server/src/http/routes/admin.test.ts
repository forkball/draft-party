import type { ArtistSuggestionView, AuthResponse, CatalogArtist } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { testCatalog } from "../../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import type { ArtistLookup } from "../../artists/lookup.ts";
import { buildTestApp, call, newGuest, type TestGuest } from "../../test/http.ts";

describeWithDatabase("admin routes", () => {
  const db = useTestDatabase();
  let app: FastifyInstance;

  beforeAll(() => {
    app = buildTestApp(db.url, {}, { catalog: testCatalog() });
  });
  afterAll(() => app.close());

  let count = 0;
  /** A signed-in player: their guest, calling with an account token. */
  async function account(admin = false): Promise<TestGuest> {
    count++;
    const guest = await newGuest(app);
    const response = await call(app, guest, "POST", "/api/auth/sign-up", {
      username: `admin${count}`,
      email: `admin${count}@example.com`,
      password: "a test password",
    });
    const { token } = response.json<AuthResponse>();
    if (admin) {
      await db.pool.query("update accounts set is_admin = true where player_id = $1", [
        guest.playerId,
      ]);
    }
    return { ...guest, token };
  }

  const suggest = (who: TestGuest, body: object) =>
    call(app, who, "POST", "/api/artist-suggestions", body).then((r) => r.json<{ id: string }>());
  const list = (who: TestGuest | null, status?: string) =>
    call(app, who, "GET", `/api/admin/artist-suggestions${status ? `?status=${status}` : ""}`);

  describe("who can review", () => {
    test.each([
      { who: "nobody", status: 401, code: "unauthorized" },
      { who: "a guest", status: 403, code: "not_signed_in" },
      { who: "an account that isn't an admin", status: 403, code: "not_admin" },
    ])("$who gets $status $code", async ({ who, status, code }) => {
      const caller =
        who === "nobody" ? null : who === "a guest" ? await newGuest(app) : await account();
      for (const response of [
        await list(caller),
        await call(app, caller, "PATCH", `/api/admin/artist-suggestions/${crypto.randomUUID()}`, {
          status: "accepted",
        }),
      ]) {
        expect(response.statusCode).toBe(status);
        expect(response.json().error.code).toBe(code);
      }
    });

    test("an admin's account says so", async () => {
      const admin = await account(true);
      const me = await call(app, admin, "GET", "/api/me");
      expect(me.json().account.isAdmin).toBe(true);
    });
  });

  describe("GET /api/admin/artist-suggestions", () => {
    test("lists the open suggestions newest first, with who sent them", async () => {
      const admin = await account(true);
      const fromGuest = await suggest(await newGuest(app), {
        kind: "tier",
        artistId: "artist-9",
        tier: 1,
        note: "Huge now",
      });
      const fromAccount = await suggest(await account(), { kind: "add", name: "Big Thief" });

      const response = await list(admin);
      expect(response.statusCode).toBe(200);
      const open = response.json<ArtistSuggestionView[]>();
      const ours = open.filter((s) => [fromGuest.id, fromAccount.id].includes(s.id));
      expect(ours).toEqual([
        {
          id: fromAccount.id,
          kind: "add",
          artistId: null,
          artistName: "Big Thief",
          currentTier: null,
          suggestedTier: null,
          currentGenres: null,
          suggestedGenres: null,
          note: null,
          status: "open",
          createdAt: expect.any(String),
          submittedBy: `admin${count}`,
          effect: null,
        },
        {
          id: fromGuest.id,
          kind: "tier",
          artistId: "artist-9",
          artistName: "Artist 9",
          currentTier: 2,
          suggestedTier: 1,
          currentGenres: null,
          suggestedGenres: null,
          note: "Huge now",
          status: "open",
          createdAt: expect.any(String),
          submittedBy: null,
          effect: null,
        },
      ]);
    });

    test("rejects an unknown status", async () => {
      const response = await list(await account(true), "maybe");
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("validation_failed");
    });
  });

  describe("PATCH /api/admin/artist-suggestions/:id", () => {
    test("moves a suggestion between statuses", async () => {
      const admin = await account(true);
      const { id } = await suggest(await newGuest(app), { kind: "other", note: "Duplicate" });
      const ids = async (status: string) =>
        (await list(admin, status)).json<ArtistSuggestionView[]>().map((s) => s.id);

      const accepted = await call(app, admin, "PATCH", `/api/admin/artist-suggestions/${id}`, {
        status: "accepted",
      });
      expect(accepted.statusCode).toBe(204);
      expect(await ids("accepted")).toContain(id);
      expect(await ids("open")).not.toContain(id);

      await call(app, admin, "PATCH", `/api/admin/artist-suggestions/${id}`, { status: "open" });
      expect(await ids("open")).toContain(id);
    });

    test.each(["not-a-uuid", crypto.randomUUID()])("returns 404 for the id %s", async (id) => {
      const response = await call(
        app,
        await account(true),
        "PATCH",
        `/api/admin/artist-suggestions/${id}`,
        { status: "declined" },
      );
      expect(response.statusCode).toBe(404);
      expect(response.json().error.code).toBe("suggestion_not_found");
    });

    test.each([{}, { status: "maybe" }, { status: "accepted", extra: 1 }])(
      "rejects %j",
      async (body) => {
        const response = await call(
          app,
          await account(true),
          "PATCH",
          `/api/admin/artist-suggestions/${crypto.randomUUID()}`,
          body,
        );
        expect(response.statusCode).toBe(400);
      },
    );
  });
});

describeWithDatabase("admin routes: changing the catalog", () => {
  const db = useTestDatabase();
  let app: FastifyInstance;
  let admin: TestGuest;
  /** What the fake Last.fm knows, by name: anyone else, it doesn't know. */
  const lastfm = new Map<string, ArtistLookup>();

  beforeAll(async () => {
    // 81 artists: one removal leaves 16 per tier, the least a full room needs.
    app = buildTestApp(
      db.url,
      {},
      { catalog: testCatalog(81), lookUpArtist: async (name) => lastfm.get(name) ?? null },
    );
    const guest = await newGuest(app);
    const response = await call(app, guest, "POST", "/api/auth/sign-up", {
      username: "catalog-admin",
      email: "catalog-admin@example.com",
      password: "a test password",
    });
    admin = { ...guest, token: response.json<AuthResponse>().token };
    await db.pool.query("update accounts set is_admin = true where player_id = $1", [
      guest.playerId,
    ]);
  });
  afterAll(() => app.close());

  const suggest = async (body: object) =>
    (await call(app, await newGuest(app), "POST", "/api/artist-suggestions", body)).json<{
      id: string;
    }>().id;
  const review = (id: string, body: object) =>
    call(app, admin, "PATCH", `/api/admin/artist-suggestions/${id}`, body);
  const catalog = async () =>
    (await call(app, null, "GET", "/api/artists")).json<CatalogArtist[]>();
  const tierOf = async (artistId: string) =>
    (await catalog()).find((artist) => artist.id === artistId)?.tier;

  test("accepting a tier change moves the artist, and reopening it moves them back", async () => {
    const id = await suggest({ kind: "tier", artistId: "artist-81", tier: 1 });

    expect((await review(id, { status: "accepted" })).statusCode).toBe(204);
    expect(await tierOf("artist-81")).toBe(1);
    expect(await catalog()).toHaveLength(81);

    expect((await review(id, { status: "open" })).statusCode).toBe(204);
    expect(await tierOf("artist-81")).toBe(5);
  });

  test("accepting a genre change sets the artist's genres, and reopening puts them back", async () => {
    const genresOf = async (artistId: string) =>
      (await catalog()).find((artist) => artist.id === artistId)?.genres;
    const id = await suggest({ kind: "genres", artistId: "artist-2", genres: ["jazz", "rnb"] });

    expect((await review(id, { status: "accepted" })).statusCode).toBe(204);
    expect(await genresOf("artist-2")).toEqual(["jazz", "rnb"]);
    const accepted = await call(app, admin, "GET", "/api/admin/artist-suggestions?status=accepted");
    expect(accepted.json<ArtistSuggestionView[]>().find((s) => s.id === id)).toMatchObject({
      kind: "genres",
      currentGenres: [],
      suggestedGenres: ["jazz", "rnb"],
      effect: { inEffect: true, tier: 1 },
    });

    // The same genres again, in any order, is nothing to change.
    const again = await call(app, await newGuest(app), "POST", "/api/artist-suggestions", {
      kind: "genres",
      artistId: "artist-2",
      genres: ["rnb", "jazz"],
    });
    expect(again.json().error.code).toBe("same_genres");

    expect((await review(id, { status: "open" })).statusCode).toBe(204);
    expect(await genresOf("artist-2")).toEqual([]);
  });

  test("the admin can pick another tier than the one suggested", async () => {
    const id = await suggest({ kind: "tier", artistId: "artist-1", tier: 3 });

    await review(id, { status: "accepted", tier: 4 });
    expect(await tierOf("artist-1")).toBe(4);

    await review(id, { status: "declined" });
    expect(await tierOf("artist-1")).toBe(1);
  });

  test("accepting an addition adds the artist, in the tier the admin picks", async () => {
    const id = await suggest({ kind: "add", name: "Big Thief" });

    // Last.fm doesn't know them, so nothing would set their tier.
    const untiered = await review(id, { status: "accepted" });
    expect(untiered.statusCode).toBe(409);
    expect(untiered.json().error.code).toBe("tier_required");

    expect((await review(id, { status: "accepted", tier: 2 })).statusCode).toBe(204);
    expect((await catalog()).find((artist) => artist.name === "Big Thief")).toEqual({
      id: "big-thief",
      name: "Big Thief",
      tier: 2,
      genres: [],
    });

    // Someone else suggested the same artist before the first was accepted.
    const again = await suggest({ kind: "add", name: "Big  Thief", tier: 1 });
    expect(again).toBeTruthy();
    const duplicate = await review(again, { status: "accepted" });
    expect(duplicate.statusCode).toBe(409);
    expect(duplicate.json().error.code).toBe("artist_exists");

    await review(id, { status: "open" });
    expect(await tierOf("big-thief")).toBeUndefined();
  });

  test("accepting an addition Last.fm knows needs no tier: their listeners set it", async () => {
    lastfm.set("Cameron Winter", {
      listeners: 1_000_000,
      genres: ["folk", "indie"],
      deezer: 1182,
      deezerCheck: null,
    });
    const id = await suggest({ kind: "add", name: "Cameron Winter" });

    expect((await review(id, { status: "accepted" })).statusCode).toBe(204);
    // More listeners than anyone in the test catalog: a headliner.
    expect((await catalog()).find((artist) => artist.id === "cameron-winter")).toEqual({
      id: "cameron-winter",
      name: "Cameron Winter",
      tier: 1,
      genres: ["folk", "indie"],
    });
    const { rows } = await db.pool.query(
      "select listeners, import_deezer_id, tier from artists where id = 'cameron-winter'",
    );
    expect(rows[0]).toEqual({ listeners: 1_000_000, import_deezer_id: 1182, tier: null });

    await review(id, { status: "open" });
    expect(await tierOf("cameron-winter")).toBeUndefined();
  });

  test("accepting a removal takes the artist out, unless a tier would be too small", async () => {
    const first = await suggest({ kind: "remove", artistId: "artist-40" });
    const second = await suggest({ kind: "remove", artistId: "artist-41" });

    expect((await review(first, { status: "accepted" })).statusCode).toBe(204);
    expect(await tierOf("artist-40")).toBeUndefined();
    expect(await catalog()).toHaveLength(80);

    const tooSmall = await review(second, { status: "accepted" });
    expect(tooSmall.statusCode).toBe(409);
    expect(tooSmall.json().error.code).toBe("catalog_too_small");
    expect(await tierOf("artist-41")).toBeDefined();
    const { rows } = await db.pool.query("select status from artist_suggestions where id = $1", [
      second,
    ]);
    expect(rows[0].status).toBe("open");

    // Undoing the first makes room for the second.
    await review(first, { status: "open" });
    expect(await tierOf("artist-40")).toBeDefined();
    expect((await review(second, { status: "accepted" })).statusCode).toBe(204);
    expect(await tierOf("artist-41")).toBeUndefined();
    await review(second, { status: "open" });
  });

  test("an artist removed since the suggestion can't be moved", async () => {
    const remove = await suggest({ kind: "remove", artistId: "artist-60" });
    const move = await suggest({ kind: "tier", artistId: "artist-60", tier: 1 });
    await review(remove, { status: "accepted" });

    const response = await review(move, { status: "accepted" });
    expect(response.statusCode).toBe(404);
    expect(response.json().error.code).toBe("artist_not_found");
    await review(remove, { status: "open" });
  });

  test("reopening is refused while a later change to the same artist stands", async () => {
    const first = await suggest({ kind: "tier", artistId: "artist-75", tier: 1 });
    const second = await suggest({ kind: "tier", artistId: "artist-75", tier: 2 });
    await review(first, { status: "accepted" });
    await review(second, { status: "accepted" });
    expect(await tierOf("artist-75")).toBe(2);

    const refused = await review(first, { status: "open" });
    expect(refused.statusCode).toBe(409);
    expect(refused.json().error.code).toBe("artist_changed");
    expect(await tierOf("artist-75")).toBe(2);

    // Undoing the later one first puts back the earlier one's tier, then the original.
    await review(second, { status: "open" });
    expect(await tierOf("artist-75")).toBe(1);
    expect((await review(first, { status: "open" })).statusCode).toBe(204);
    expect(await tierOf("artist-75")).toBe(5);
  });

  test("records who made each change, and the undo as another change", async () => {
    const id = await suggest({ kind: "tier", artistId: "artist-76", tier: 1 });
    await review(id, { status: "accepted" });
    await review(id, { status: "declined" });

    const { rows } = await db.pool.query(
      `select player_id, suggestion_id, undoes is not null as undo, changes
       from artist_edits where artist_id = 'artist-76' order by id`,
    );
    expect(rows).toEqual([
      { player_id: admin.playerId, suggestion_id: id, undo: false, changes: { tier: [null, 1] } },
      { player_id: admin.playerId, suggestion_id: id, undo: true, changes: { tier: [1, null] } },
    ]);
  });

  test("accepted suggestions say whether their change still stands", async () => {
    const accepted = async () =>
      (await call(app, admin, "GET", "/api/admin/artist-suggestions?status=accepted")).json<
        ArtistSuggestionView[]
      >();
    const effectOf = async (id: string) => (await accepted()).find((s) => s.id === id)?.effect;

    const move = await suggest({ kind: "tier", artistId: "artist-77", tier: 1 });
    await review(move, { status: "accepted" });
    expect(await effectOf(move)).toEqual({ inEffect: true, tier: 1 });

    const remove = await suggest({ kind: "remove", artistId: "artist-78" });
    await review(remove, { status: "accepted" });
    expect(await effectOf(remove)).toEqual({ inEffect: true, tier: null });

    const other = await suggest({ kind: "other", note: "A duplicate somewhere" });
    await review(other, { status: "accepted" });
    expect(await effectOf(other)).toBeNull();

    // A later change to the same artist takes over.
    const later = await suggest({ kind: "tier", artistId: "artist-77", tier: 3 });
    await review(later, { status: "accepted" });
    expect(await effectOf(move)).toEqual({ inEffect: false, tier: 3 });

    for (const id of [later, move, remove, other]) await review(id, { status: "open" });
  });
});

describeWithDatabase("admin routes: an import after a review", () => {
  const db = useTestDatabase();

  test("a change to an artist the next import drops is no longer in effect", async () => {
    const before = buildTestApp(db.url, {}, { catalog: testCatalog(81) });
    const guest = await newGuest(before);
    const response = await call(before, guest, "POST", "/api/auth/sign-up", {
      username: "import-admin",
      email: "import-admin@example.com",
      password: "a test password",
    });
    const admin = { ...guest, token: response.json<AuthResponse>().token };
    await db.pool.query("update accounts set is_admin = true where player_id = $1", [
      guest.playerId,
    ]);
    const { id } = (
      await call(before, guest, "POST", "/api/artist-suggestions", {
        kind: "tier",
        artistId: "artist-81",
        tier: 1,
      })
    ).json<{ id: string }>();
    await call(before, admin, "PATCH", `/api/admin/artist-suggestions/${id}`, {
      status: "accepted",
    });
    await before.close();

    // The next deploy's artists.yml no longer has artist-81.
    const after = buildTestApp(db.url, {}, { catalog: testCatalog(80) });
    const list = await call(after, admin, "GET", "/api/admin/artist-suggestions?status=accepted");
    expect(list.json<ArtistSuggestionView[]>()[0]!.effect).toEqual({ inEffect: false, tier: null });
    await after.close();
  });
});
