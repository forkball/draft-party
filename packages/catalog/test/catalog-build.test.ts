import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { aggregateLibraries, buildCatalog, catalogToYaml } from "../src/catalog-build.ts";
import { parseCatalog } from "../src/schema.ts";
import { slugify } from "../src/slug.ts";

describe("aggregateLibraries", () => {
  it("ranks artists by the most plays one user gave them", () => {
    const ranking = aggregateLibraries([
      [
        { name: "Big", playcount: 9000 },
        { name: "Shared", playcount: 40 },
      ],
      [
        { name: "Small", playcount: 6 },
        { name: "Shared", playcount: 45 },
      ],
    ]);
    // Shared's two users aren't added up: neither of them played it more than 45 times.
    expect(ranking).toEqual([
      { name: "Big", plays: 9000 },
      { name: "Shared", plays: 45 },
      { name: "Small", plays: 6 },
    ]);
  });

  it("merges spellings, counting a user's together and showing the most played one", () => {
    const ranking = aggregateLibraries([
      [
        { name: "Beyonce", playcount: 1 },
        { name: "Beyoncé", playcount: 3 },
      ],
      [{ name: "beyonce", playcount: 2 }],
    ]);
    expect(ranking).toEqual([{ name: "Beyoncé", plays: 4 }]);
  });

  it("corrects known misspellings and skips names with no slug", () => {
    const ranking = aggregateLibraries([
      [
        { name: "JAŸ-Z", playcount: 2 },
        { name: "米津玄師", playcount: 2 },
      ],
    ]);
    expect(ranking.map((c) => c.name)).toEqual(["JAY-Z"]);
  });
});

describe("slugify", () => {
  it.each([
    ["Fred again..", "fred-again"],
    ["Björk", "bjork"],
    ["Simon & Garfunkel", "simon-and-garfunkel"],
    ["Tyler, The Creator", "tyler-the-creator"],
    ["米津玄師", ""],
  ])("%s → %s", (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });
});

describe("buildCatalog", () => {
  it("keeps existing ids", () => {
    const { artists } = buildCatalog(
      [
        { name: "Radiohead", popularity: 500 },
        { name: "Björk", popularity: 300 },
      ],
      [{ id: "radiohead-uk", name: "radiohead" }],
    );
    expect(artists).toEqual([
      { id: "radiohead-uk", name: "Radiohead", popularity: 500, genres: [] },
      { id: "bjork", name: "Björk", popularity: 300, genres: [] },
    ]);
  });

  it("skips duplicates, missing counts and names with no slug", () => {
    const { artists, skipped } = buildCatalog([
      { name: "Sia", popularity: 5 },
      { name: "Nobody", popularity: 0 },
      { name: "米津玄師", popularity: 3 },
    ]);
    expect(artists.map((a) => a.id)).toEqual(["sia"]);
    expect(skipped).toEqual([
      "Nobody: not on Last.fm",
      "米津玄師: no Latin letters to make an id from",
    ]);
  });

  it("merges spellings of the same artist, keeping the most popular", () => {
    const { artists, skipped } = buildCatalog([
      { name: "Beyonce", popularity: 9 },
      { name: "SIA", popularity: 8 },
      { name: "Beyoncé", popularity: 10 },
      { name: "Sia!", popularity: 7 },
    ]);
    expect(artists).toEqual([
      { id: "beyonce", name: "Beyoncé", popularity: 10, genres: [] },
      { id: "sia", name: "SIA", popularity: 8, genres: [] },
    ]);
    expect(skipped).toEqual(["Beyonce: same artist as Beyoncé", "Sia!: same artist as SIA"]);
  });

  it("shows JAŸ-Z as JAY-Z", () => {
    const { artists } = buildCatalog([
      { name: "JAŸ-Z", popularity: 9 },
      { name: "JAY-Z", popularity: 5 },
    ]);
    expect(artists).toEqual([{ id: "jay-z", name: "JAY-Z", popularity: 9, genres: [] }]);
  });

  it("keeps an existing id when the spelling changes", () => {
    const { artists } = buildCatalog(
      [{ name: "JAY-Z", popularity: 9 }],
      [{ id: "jay-z-old", name: "JAŸ-Z" }],
    );
    expect(artists.map((a) => a.id)).toEqual(["jay-z-old"]);
  });

  it("numbers a new artist whose slug is an existing artist's id", () => {
    const { artists } = buildCatalog(
      [
        { name: "Moby", popularity: 9 },
        { name: "The Moby", popularity: 8 },
      ],
      [{ id: "moby", name: "The Moby" }],
    );
    expect(artists.map((a) => a.id)).toEqual(["moby-2", "moby"]);
  });
});

describe("catalogToYaml", () => {
  it("writes a file the catalog loader accepts", () => {
    const artists = [
      { id: "fred-again", name: "Fred again..", popularity: 2, genres: ["electronic" as const] },
      { id: "bjork", name: "Björk", popularity: 1, genres: [] },
    ];
    const yaml = catalogToYaml(artists, "2026-11-19", ["someone"]);
    expect(yaml).toContain("  genres: [electronic]");
    expect(parseCatalog(parse(yaml), "inline")).toEqual(artists);
  });

  it("writes who an artist is on MusicBrainz as Prettier would", () => {
    const artists = [
      {
        id: "jimi-hendrix",
        name: "Jimi Hendrix",
        popularity: 1,
        genres: [],
        musicbrainz: {
          ids: ["06fb1c8b-566e-4cb2-985b-b467c90781d4", "c9fa0d09-bcb4-4adc-9e74-1d7a1b4db7cc"],
          start: 1952,
        },
      },
    ];
    const yaml = catalogToYaml(artists, "2026-11-19", ["someone"]);
    expect(yaml).toContain(
      "  musicbrainz:\n    ids: [06fb1c8b-566e-4cb2-985b-b467c90781d4, c9fa0d09-bcb4-4adc-9e74-1d7a1b4db7cc]\n    start: 1952\n",
    );
    expect(parseCatalog(parse(yaml), "inline")).toEqual(artists);
  });

  it("names the users whose libraries it came from", () => {
    const yaml = catalogToYaml([], "2026-11-19", ["someone", "someone-else"]);
    expect(yaml).toContain(
      "# Imported 2026-11-19 from the all-time libraries of these Last.fm users:\n# someone, someone-else.",
    );
  });

  it("lists the most popular first, ties by id", () => {
    const yaml = catalogToYaml(
      [
        { id: "small", name: "Small", popularity: 1, genres: [] },
        { id: "b-tie", name: "B Tie", popularity: 5, genres: [] },
        { id: "a-tie", name: "A Tie", popularity: 5, genres: [] },
      ],
      "2026-11-19",
      ["someone"],
    );
    const ids = parseCatalog(parse(yaml), "inline").map((a) => a.id);
    expect(ids).toEqual(["a-tie", "b-tie", "small"]);
  });
});
