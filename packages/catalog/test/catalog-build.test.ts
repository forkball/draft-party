import { describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import {
  aggregateLibraries,
  buildCatalog,
  catalogToYaml,
  pickFromLibraries,
  type ArtistInfo,
} from "../src/catalog-build.ts";
import { GENRES } from "@draft/festival";
import { parseCatalog } from "../src/schema.ts";
import { slugify } from "../src/slug.ts";

describe("aggregateLibraries", () => {
  it("counts each user equally, whatever the size of their library", () => {
    const ranking = aggregateLibraries([
      [
        { name: "Big", playcount: 9000 },
        { name: "Shared", playcount: 1000 },
      ],
      [
        { name: "Small", playcount: 6 },
        { name: "Shared", playcount: 4 },
      ],
    ]);
    // Big: 0.9 of the first user's plays. Small: 0.6 of the second's. Shared: 0.1 + 0.4.
    expect(ranking).toEqual([
      { name: "Big", score: expect.closeTo(0.9), users: 1 },
      { name: "Small", score: expect.closeTo(0.6), users: 1 },
      { name: "Shared", score: expect.closeTo(0.5), users: 2 },
    ]);
  });

  it("merges spellings, showing the most played one", () => {
    const ranking = aggregateLibraries([
      [
        { name: "Beyonce", playcount: 1 },
        { name: "Beyoncé", playcount: 3 },
      ],
      [{ name: "beyonce", playcount: 1 }],
    ]);
    expect(ranking).toEqual([{ name: "Beyoncé", score: expect.closeTo(2), users: 2 }]);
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

describe("pickFromLibraries", () => {
  const info: Record<string, ArtistInfo> = {
    A: { listeners: 9, genres: ["pop"] },
    B: { listeners: 8, genres: ["pop"] },
    Unknown: { listeners: 0, genres: ["jazz"] },
    C: { listeners: 7, genres: ["rock"] },
    D: { listeners: 6, genres: ["jazz", "pop"] },
    E: { listeners: 5, genres: ["jazz"] },
  };
  const ranking = (names: string[]) => names.map((name) => ({ name, score: 1, users: 1 }));
  const lookup = () => vi.fn((name: string) => Promise.resolve(info[name]!));

  it("takes the top count, then only artists in a genre that's short", async () => {
    const { picks, perGenre } = await pickFromLibraries(ranking(Object.keys(info)), {
      count: 2,
      perGenre: 1,
      maxLookups: 100,
      lookup: lookup(),
    });
    // A and B make the count. Then C for rock and D for jazz; E's jazz is full by then.
    expect(picks.map((p) => p.name)).toEqual(["A", "B", "C", "D"]);
    expect(perGenre.get("pop")).toBe(3);
    expect(perGenre.get("jazz")).toBe(1);
  });

  it("stops once every genre is full", async () => {
    const fn = vi.fn((name: string) =>
      Promise.resolve(name === "Everything" ? { listeners: 1, genres: [...GENRES] } : info[name]!),
    );
    const { picks } = await pickFromLibraries(ranking(["Everything", "A"]), {
      count: 1,
      perGenre: 1,
      maxLookups: 100,
      lookup: fn,
    });
    expect(picks.map((p) => p.name)).toEqual(["Everything"]);
    expect(fn).toHaveBeenCalledOnce();
  });

  it("runs readAhead lookups at once, still picking in ranking order", async () => {
    let inFlight = 0;
    let most = 0;
    const fn = vi.fn(async (name: string) => {
      most = Math.max(most, ++inFlight);
      // The first answers last.
      await new Promise((resolve) => setTimeout(resolve, name === "A" ? 20 : 1));
      inFlight--;
      return info[name]!;
    });
    const { picks } = await pickFromLibraries(ranking(["A", "B", "C"]), {
      count: 3,
      perGenre: 1,
      maxLookups: 100,
      lookup: fn,
      readAhead: 3,
    });
    expect(picks.map((p) => p.name)).toEqual(["A", "B", "C"]);
    expect(most).toBe(3);
  });

  it("skips artists with no listener count and stops at maxLookups", async () => {
    const fn = lookup();
    const { picks } = await pickFromLibraries(ranking(Object.keys(info)), {
      count: 10,
      perGenre: 1,
      maxLookups: 4,
      lookup: fn,
    });
    expect(picks.map((p) => p.name)).toEqual(["A", "B", "C"]);
    expect(fn).toHaveBeenCalledTimes(4);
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
  it("uses listeners as popularity and keeps existing ids", () => {
    const { artists } = buildCatalog(
      [
        { name: "Radiohead", listeners: 500 },
        { name: "Björk", listeners: 300 },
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
      { name: "Sia", listeners: 5 },
      { name: "Nobody", listeners: 0 },
      { name: "米津玄師", listeners: 3 },
    ]);
    expect(artists.map((a) => a.id)).toEqual(["sia"]);
    expect(skipped).toEqual([
      "Nobody: no listener count",
      "米津玄師: no Latin letters to make an id from",
    ]);
  });

  it("merges spellings of the same artist, keeping the most listeners", () => {
    const { artists, skipped } = buildCatalog([
      { name: "Beyonce", listeners: 9 },
      { name: "SIA", listeners: 8 },
      { name: "Beyoncé", listeners: 10 },
      { name: "Sia!", listeners: 7 },
    ]);
    expect(artists).toEqual([
      { id: "beyonce", name: "Beyoncé", popularity: 10, genres: [] },
      { id: "sia", name: "SIA", popularity: 8, genres: [] },
    ]);
    expect(skipped).toEqual(["Beyonce: same artist as Beyoncé", "Sia!: same artist as SIA"]);
  });

  it("shows JAŸ-Z as JAY-Z", () => {
    const { artists } = buildCatalog([
      { name: "JAŸ-Z", listeners: 9 },
      { name: "JAY-Z", listeners: 5 },
    ]);
    expect(artists).toEqual([{ id: "jay-z", name: "JAY-Z", popularity: 9, genres: [] }]);
  });

  it("keeps an existing id when the spelling changes", () => {
    const { artists } = buildCatalog(
      [{ name: "JAY-Z", listeners: 9 }],
      [{ id: "jay-z-old", name: "JAŸ-Z" }],
    );
    expect(artists.map((a) => a.id)).toEqual(["jay-z-old"]);
  });

  it("numbers a new artist whose slug is an existing artist's id", () => {
    const { artists } = buildCatalog(
      [
        { name: "Moby", listeners: 9 },
        { name: "The Moby", listeners: 8 },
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
    const yaml = catalogToYaml(artists, "2026-11-19");
    expect(yaml).toContain("# Imported 2026-11-19 from the global top-artists chart.");
    expect(yaml).toContain("  genres: [electronic]");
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
    );
    const ids = parseCatalog(parse(yaml), "inline").map((a) => a.id);
    expect(ids).toEqual(["a-tie", "b-tie", "small"]);
  });
});
