import type { CatalogArtist, FiltersResponse } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { ERROR_MESSAGES } from "../errors.ts";
import { testCatalog } from "../../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { buildTestApp, call, newGuest } from "../../test/http.ts";

describeWithDatabase("artist routes", () => {
  const db = useTestDatabase();
  let app: FastifyInstance;

  beforeAll(() => {
    // 40 artists: 8 per tier, artist-1 to artist-8 headlining.
    app = buildTestApp(db.url, {}, { catalog: testCatalog() });
  });
  afterAll(() => app.close());

  const saved = async (id: string) =>
    (await db.pool.query("select * from artist_suggestions where id = $1", [id])).rows[0];

  describe("GET /api/artists", () => {
    test("lists the catalog as drafts tier it, headliners first, without a token", async () => {
      const response = await call(app, null, "GET", "/api/artists");

      expect(response.statusCode).toBe(200);
      const artists = response.json<CatalogArtist[]>();
      expect(artists).toHaveLength(40);
      expect(artists[0]).toEqual({ id: "artist-1", name: "Artist 1", tier: 1, genres: [] });
      expect(artists[8]).toEqual({ id: "artist-9", name: "Artist 9", tier: 2, genres: [] });
      expect(artists.at(-1)).toEqual({ id: "artist-40", name: "Artist 40", tier: 5, genres: [] });
    });
  });

  describe("GET /api/filters", () => {
    test("lists every artist's genres and decades, without names or a token", async () => {
      // The test catalog's artists have neither. How they're worked out is tested on the catalog.
      const response = await call(app, null, "GET", "/api/filters");
      expect(response.statusCode).toBe(200);
      const { artists } = response.json<FiltersResponse>();
      expect(artists).toHaveLength(40);
      expect(artists[0]).toEqual({ genres: [], decades: [] });
    });
  });

  describe("POST /api/artist-suggestions", () => {
    test("saves a tier change with the artist's tier at the time", async () => {
      const guest = await newGuest(app);
      const response = await call(app, guest, "POST", "/api/artist-suggestions", {
        kind: "tier",
        artistId: "artist-9",
        tier: 1,
        note: "  They sell out arenas.  ",
      });

      expect(response.statusCode).toBe(201);
      expect(await saved(response.json().id)).toMatchObject({
        player_id: guest.playerId,
        kind: "tier",
        artist_id: "artist-9",
        artist_name: "Artist 9",
        current_tier: 2,
        suggested_tier: 1,
        note: "They sell out arenas.",
        status: "open",
      });
    });

    test("saves a new artist, with or without a tier", async () => {
      const guest = await newGuest(app);
      const withTier = await call(app, guest, "POST", "/api/artist-suggestions", {
        kind: "add",
        name: " Phoebe Bridgers ",
        tier: 2,
      });
      const without = await call(app, guest, "POST", "/api/artist-suggestions", {
        kind: "add",
        name: "Big Thief",
      });

      expect(await saved(withTier.json().id)).toMatchObject({
        kind: "add",
        artist_id: null,
        artist_name: "Phoebe Bridgers",
        suggested_tier: 2,
        note: null,
      });
      expect(await saved(without.json().id)).toMatchObject({
        artist_name: "Big Thief",
        suggested_tier: null,
      });
    });

    test("saves a removal with the artist's tier at the time", async () => {
      const response = await call(app, await newGuest(app), "POST", "/api/artist-suggestions", {
        kind: "remove",
        artistId: "artist-40",
        note: "A duplicate",
      });

      expect(response.statusCode).toBe(201);
      expect(await saved(response.json().id)).toMatchObject({
        kind: "remove",
        artist_id: "artist-40",
        artist_name: "Artist 40",
        current_tier: 5,
        suggested_tier: null,
        note: "A duplicate",
      });
    });

    test("saves a genre change with the artist's genres at the time", async () => {
      const response = await call(app, await newGuest(app), "POST", "/api/artist-suggestions", {
        kind: "genres",
        artistId: "artist-3",
        genres: ["folk", "indie"],
      });

      expect(response.statusCode).toBe(201);
      expect(await saved(response.json().id)).toMatchObject({
        kind: "genres",
        artist_id: "artist-3",
        artist_name: "Artist 3",
        current_tier: 1,
        current_genres: [],
        suggested_genres: ["folk", "indie"],
      });
    });

    test("saves anything else as a note, about an artist or not", async () => {
      const guest = await newGuest(app);
      const about = await call(app, guest, "POST", "/api/artist-suggestions", {
        kind: "other",
        artistId: "artist-40",
        note: "This is a side project of Artist 3.\nRemove it?",
      });
      const general = await call(app, guest, "POST", "/api/artist-suggestions", {
        kind: "other",
        note: "More jazz, please.",
      });

      expect(await saved(about.json().id)).toMatchObject({
        artist_id: "artist-40",
        artist_name: "Artist 40",
        current_tier: 5,
        note: "This is a side project of Artist 3.\nRemove it?",
      });
      expect(await saved(general.json().id)).toMatchObject({
        artist_id: null,
        note: "More jazz, please.",
      });
    });

    test.each([
      { body: undefined, field: "body" },
      { body: { kind: "rename" }, field: "kind" },
      { body: { kind: "tier", artistId: "artist-1" }, field: "tier" },
      { body: { kind: "tier", artistId: "artist-1", tier: 6 }, field: "tier" },
      { body: { kind: "add", name: "  " }, field: "name" },
      { body: { kind: "add", name: "x".repeat(101) }, field: "name" },
      { body: { kind: "remove" }, field: "artistId" },
      { body: { kind: "remove", artistId: "artist-1", tier: 2 }, field: "tier" },
      { body: { kind: "genres", artistId: "artist-1", genres: [] }, field: "genres" },
      { body: { kind: "genres", artistId: "artist-1", genres: ["polka"] }, field: "genres" },
      { body: { kind: "genres", artistId: "artist-1", genres: ["pop", "pop"] }, field: "genres" },
      {
        body: { kind: "genres", artistId: "artist-1", genres: ["pop", "rock", "folk", "jazz"] },
        field: "genres",
      },
      { body: { kind: "other" }, field: "note" },
      { body: { kind: "other", note: "x".repeat(501) }, field: "note" },
      { body: { kind: "other", note: "a\u0000b" }, field: "note" },
      { body: { kind: "other", note: "Hi", extra: true }, field: "extra" },
    ])("rejects $body, naming $field", async ({ body, field }) => {
      const response = await call(
        app,
        await newGuest(app),
        "POST",
        "/api/artist-suggestions",
        body,
      );
      expect(response.statusCode).toBe(400);
      expect(response.json().error.code).toBe("validation_failed");
      expect(response.json().error.message).toContain(field);
    });

    test.each([
      {
        body: { kind: "tier", artistId: "nobody", tier: 1 },
        code: "artist_not_found",
        status: 404,
      },
      {
        body: { kind: "remove", artistId: "nobody" },
        code: "artist_not_found",
        status: 404,
      },
      {
        body: { kind: "genres", artistId: "nobody", genres: ["pop"] },
        code: "artist_not_found",
        status: 404,
      },
      {
        body: { kind: "other", artistId: "nobody", note: "Hi" },
        code: "artist_not_found",
        status: 404,
      },
      {
        body: { kind: "tier", artistId: "artist-1", tier: 1 },
        code: "already_in_tier",
        status: 409,
      },
      { body: { kind: "add", name: "artist 7" }, code: "artist_exists", status: 409 },
    ] as const)("returns $status $code for $body", async ({ body, code, status }) => {
      const response = await call(
        app,
        await newGuest(app),
        "POST",
        "/api/artist-suggestions",
        body,
      );
      expect(response.statusCode).toBe(status);
      expect(response.json()).toEqual({
        error: { code, message: ERROR_MESSAGES[code] },
      });
    });

    test("needs a guest token", async () => {
      const response = await call(app, null, "POST", "/api/artist-suggestions", {
        kind: "add",
        name: "Big Thief",
      });
      expect(response.statusCode).toBe(401);
    });

    test("returns 429 when one guest sends too many in an hour", async () => {
      const guest = await newGuest(app);
      const statuses = [];
      for (let i = 0; i < 11; i++) {
        const response = await call(app, guest, "POST", "/api/artist-suggestions", {
          kind: "add",
          name: `New artist ${i}`,
        });
        statuses.push(response.statusCode);
      }
      expect(statuses).toEqual([...Array<number>(10).fill(201), 429]);
    });
  });
});
