import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { MAX_PLAYERS, POOL_DEPTH_PER_PLAYER, TIER_COUNT } from "@draft/game";
import { describe, expect, it } from "vitest";
import {
  CatalogError,
  DEFAULT_CATALOG_PATH,
  parseCatalog,
  YamlCatalogSource,
} from "../src/index.ts";

const fixture = (name: string) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url));

const MIN_CATALOG_SIZE = TIER_COUNT * POOL_DEPTH_PER_PLAYER * MAX_PLAYERS;

describe("YamlCatalogSource", () => {
  it("loads the committed catalog by default", async () => {
    const source = new YamlCatalogSource();
    expect(source.path).toBe(DEFAULT_CATALOG_PATH);

    const artists = await source.getArtists();
    expect(artists.length).toBeGreaterThanOrEqual(60);
    for (const { deezer, deezer_check: _, years: __, ...artist } of artists) {
      expect(artist).toEqual({
        id: expect.any(String),
        name: expect.any(String),
        popularity: expect.any(Number),
        genres: expect.any(Array),
      });
      if (deezer !== undefined) expect(deezer).toBeGreaterThan(0);
    }
  });

  it("reads an explicit path", async () => {
    const artists = await new YamlCatalogSource(fixture("valid.yml")).getArtists();
    expect(artists).toEqual([
      { id: "fixture-headliner", name: "Fixture Headliner", popularity: 90, genres: ["rock"] },
      { id: "fixture-opener", name: "Fixture Opener", popularity: 10.5, genres: [] },
    ]);
  });

  it("reads the file once, even for concurrent calls", async () => {
    const source = new YamlCatalogSource(fixture("valid.yml"));
    const [first, second] = await Promise.all([source.getArtists(), source.getArtists()]);
    expect(second).toBe(first);
    expect(await source.getArtists()).toBe(first);
  });

  it("doesn't cache a failed load", async () => {
    const dir = await mkdtemp(join(tmpdir(), "catalog-"));
    try {
      const path = join(dir, "artists.yml");
      const source = new YamlCatalogSource(path);
      await expect(source.getArtists()).rejects.toThrow(CatalogError);

      await writeFile(path, "- { id: late-act, name: Late Act, popularity: 1 }\n");
      expect(await source.getArtists()).toHaveLength(1);
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});

describe("validation", () => {
  it.each([
    ["duplicate-id.yml", 'entry 2 (id "same-act"): duplicate id "same-act" (also entry 1)'],
    [
      "duplicate-name.yml",
      'entry 2 (id "the-band-again"): duplicate name "THE BAND" (also entry 1)',
    ],
    ["missing-field.yml", 'entry 2 (id "nameless-act"): name:'],
    ["zero-popularity.yml", 'entry 1 (id "unknown-act"): popularity: must be greater than 0'],
    ["negative-popularity.yml", 'entry 1 (id "negative-act"): popularity: must be greater than 0'],
    ["bad-slug.yml", 'entry 1 (id "Not A Slug"): id: must be a lowercase slug'],
    ["bad-deezer.yml", 'entry 1 (id "bad-deezer"): deezer: must be a Deezer artist ID'],
    ["not-a-list.yml", "must be a list of artists"],
    ["invalid-yaml.yml", "invalid-yaml.yml"],
  ])("rejects %s", async (file, message) => {
    const error = await new YamlCatalogSource(fixture(file)).getArtists().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(CatalogError);
    expect((error as CatalogError).message).toContain(message);
  });

  it("defaults genres to none", () => {
    const [artist] = parseCatalog([{ id: "act", name: "Act", popularity: 1 }], "inline");
    expect(artist!.genres).toEqual([]);
  });

  it.each([
    [["polka"], "genres.0:"],
    [["pop", "pop"], "genres: lists a genre twice"],
  ])("rejects genres %j", (genres, message) => {
    const data = [{ id: "act", name: "Act", popularity: 1, genres }];
    expect(() => parseCatalog(data, "inline")).toThrow(message);
  });

  it("reads who an artist is on MusicBrainz", () => {
    const musicbrainz = { ids: ["06fb1c8b-566e-4cb2-985b-b467c90781d4"], start: 1956 };
    const data = [{ id: "act", name: "Act", popularity: 1, musicbrainz }];
    expect(parseCatalog(data, "inline")[0]!.musicbrainz).toEqual(musicbrainz);
  });

  it.each([
    [{ ids: [] }, "musicbrainz.ids: can't be empty"],
    [{ ids: ["not-an-id"] }, "musicbrainz.ids.0: must be a MusicBrainz ID"],
    [
      { ids: ["06fb1c8b-566e-4cb2-985b-b467c90781d4"], start: 99 },
      "musicbrainz.start: must be a year",
    ],
  ])("rejects musicbrainz %j", (musicbrainz, message) => {
    const data = [{ id: "act", name: "Act", popularity: 1, musicbrainz }];
    expect(() => parseCatalog(data, "inline")).toThrow(message);
  });

  it("reports every bad entry, not just the first", () => {
    const data = [
      { id: "ok-act", name: "OK Act", popularity: 1 },
      { id: "no-popularity", name: "No Popularity" },
      { id: "ok-act", name: "Ok act", popularity: 2 },
    ];
    expect(() => parseCatalog(data, "inline")).toThrow(
      expect.objectContaining({
        problems: [
          'entry 2 (id "no-popularity"): popularity: Invalid input: expected number, received undefined',
          'entry 3 (id "ok-act"): duplicate id "ok-act" (also entry 1)',
          'entry 3 (id "ok-act"): duplicate name "Ok act" (also entry 1)',
        ],
      }),
    );
  });
});

describe("catalog depth", () => {
  // A catalog too small for a full room should fail CI, not a lobby.
  async function expectEnoughArtists(path: string) {
    const artists = await new YamlCatalogSource(path).getArtists();
    expect(artists.length, `${path} has too few artists`).toBeGreaterThanOrEqual(MIN_CATALOG_SIZE);
  }

  it(`the committed catalog has at least ${MIN_CATALOG_SIZE} artists`, async () => {
    await expectEnoughArtists(DEFAULT_CATALOG_PATH);
  });

  it(`fails for a catalog of ${MIN_CATALOG_SIZE - 1}`, async () => {
    const dir = await mkdtemp(join(tmpdir(), "catalog-"));
    try {
      const path = join(dir, "artists.yml");
      const entries = Array.from(
        { length: MIN_CATALOG_SIZE - 1 },
        (_, i) => `- { id: act-${i}, name: Act ${i}, popularity: ${i + 1} }`,
      );
      await writeFile(path, `${entries.join("\n")}\n`);
      await expect(expectEnoughArtists(path)).rejects.toThrow("too few artists");
    } finally {
      await rm(dir, { recursive: true });
    }
  });
});
