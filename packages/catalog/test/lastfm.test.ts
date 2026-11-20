import { describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import {
  buildCatalog,
  catalogToYaml,
  fetchListeners,
  fetchTopArtists,
  fetchTopTags,
  genresFromTags,
} from "../src/lastfm.ts";
import { parseCatalog } from "../src/schema.ts";
import { slugify } from "../src/slug.ts";

function chartPage(names: string[]) {
  return Response.json({
    artists: { artist: names.map((name, i) => ({ name, listeners: String(1000 - i) })) },
  });
}

describe("fetchTopArtists", () => {
  it("pages through the chart until it has enough", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(chartPage(["A", "B"]))
      .mockResolvedValueOnce(chartPage(["C", "D"]));
    const artists = await fetchTopArtists("key", 3, fetchFn);

    expect(artists).toEqual([
      { name: "A", listeners: 1000 },
      { name: "B", listeners: 999 },
      { name: "C", listeners: 1000 },
    ]);
    const urls = fetchFn.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.map((u) => u.searchParams.get("page"))).toEqual(["1", "2"]);
    expect(urls[0]!.searchParams.get("api_key")).toBe("key");
  });

  it("stops when the chart runs out", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(chartPage([]));
    expect(await fetchTopArtists("key", 10, fetchFn)).toEqual([]);
  });

  it("reports Last.fm's error message", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 10, message: "Invalid API key" }, { status: 403 }));
    await expect(fetchTopArtists("bad", 10, fetchFn)).rejects.toThrow(
      "Last.fm error 10: Invalid API key",
    );
  });
});

describe("fetchListeners", () => {
  it("reads the artist's listener count", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ artist: { stats: { listeners: "4200000" } } }));
    expect(await fetchListeners("key", "JAY-Z", fetchFn)).toBe(4200000);
    const url = new URL(String(fetchFn.mock.calls[0]![0]));
    expect(url.searchParams.get("method")).toBe("artist.getinfo");
    expect(url.searchParams.get("artist")).toBe("JAY-Z");
  });

  it("is 0 for an artist Last.fm doesn't know", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ error: 6, message: "The artist you supplied could not be found" }),
      );
    expect(await fetchListeners("key", "Nobody", fetchFn)).toBe(0);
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
      [{ id: "radiohead-uk", name: "radiohead", popularity: 1, genres: [] }],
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
      [{ id: "jay-z-old", name: "JAŸ-Z", popularity: 1, genres: [] }],
    );
    expect(artists.map((a) => a.id)).toEqual(["jay-z-old"]);
  });

  it("numbers a new artist whose slug is an existing artist's id", () => {
    const { artists } = buildCatalog(
      [
        { name: "Moby", listeners: 9 },
        { name: "The Moby", listeners: 8 },
      ],
      [{ id: "moby", name: "The Moby", popularity: 1, genres: [] }],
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
    expect(yaml).toContain("# Imported 2026-11-19.");
    expect(yaml).toContain("  genres: [ electronic ]");
    expect(parseCatalog(parse(yaml), "inline")).toEqual(artists);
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

describe("fetchTopTags", () => {
  it("returns the artist's tags, most used first", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        toptags: {
          tag: [
            { name: "rock", count: 100 },
            { name: "britpop", count: "61" },
          ],
        },
      }),
    );
    expect(await fetchTopTags("key", "Oasis", fetchFn)).toEqual([
      { name: "rock", count: 100 },
      { name: "britpop", count: 61 },
    ]);
    const url = new URL(String(fetchFn.mock.calls[0]![0]));
    expect(url.searchParams.get("method")).toBe("artist.gettoptags");
    expect(url.searchParams.get("artist")).toBe("Oasis");
  });

  it("returns no tags for an artist with none", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(Response.json({ toptags: {} }));
    expect(await fetchTopTags("key", "Nobody", fetchFn)).toEqual([]);
  });

  it("returns no tags for an artist Last.fm doesn't know", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 6, message: "The artist could not be found" }));
    expect(await fetchTopTags("key", "Nobody", fetchFn)).toEqual([]);
  });

  it("throws other errors", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 29, message: "Rate limit exceeded" }));
    await expect(fetchTopTags("key", "Oasis", fetchFn)).rejects.toThrow("Rate limit exceeded");
  });
});

describe("genresFromTags", () => {
  it("maps tags to genres in order, without repeats", () => {
    const { genres } = genresFromTags([
      { name: "Indie Rock", count: 100 },
      { name: "rock", count: 80 },
      { name: "britpop", count: 50 },
    ]);
    expect(genres).toEqual(["indie", "rock"]);
  });

  it("ignores rarely used tags and lists common unmapped ones", () => {
    expect(
      genresFromTags([
        { name: "seen live", count: 100 },
        { name: "pop", count: 60 },
        { name: "jazz", count: 5 },
      ]),
    ).toEqual({ genres: ["pop"], unmapped: ["seen live"] });
  });

  it("keeps at most three genres", () => {
    const { genres } = genresFromTags([
      { name: "k-pop", count: 100 },
      { name: "hip-hop", count: 90 },
      { name: "rnb", count: 80 },
    ]);
    expect(genres).toEqual(["k-pop", "pop", "hip-hop"]);
  });
});
