import { describe, expect, it, vi } from "vitest";
import { parse } from "yaml";
import { buildCatalog, catalogToYaml, fetchTopArtists, slugify } from "../src/lastfm.ts";
import { parseCatalog } from "../src/schema.ts";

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
      [{ id: "radiohead-uk", name: "radiohead", popularity: 1 }],
    );
    expect(artists).toEqual([
      { id: "radiohead-uk", name: "Radiohead", popularity: 500 },
      { id: "bjork", name: "Björk", popularity: 300 },
    ]);
  });

  it("skips duplicates, missing counts and names with no slug", () => {
    const { artists, skipped } = buildCatalog([
      { name: "Sia", listeners: 5 },
      { name: "SIA", listeners: 4 },
      { name: "Nobody", listeners: 0 },
      { name: "米津玄師", listeners: 3 },
    ]);
    expect(artists.map((a) => a.id)).toEqual(["sia"]);
    expect(skipped).toEqual([
      "SIA: duplicate name",
      "Nobody: no listener count",
      "米津玄師: no Latin letters to make an id from",
    ]);
  });

  it("numbers a clashing slug without taking an existing artist's id", () => {
    const { artists } = buildCatalog(
      [
        { name: "Sia!", listeners: 9 },
        { name: "Sia?", listeners: 8 },
        { name: "Sia", listeners: 7 },
      ],
      [{ id: "sia", name: "Sia", popularity: 1 }],
    );
    expect(artists.map((a) => a.id)).toEqual(["sia-2", "sia-3", "sia"]);
  });
});

describe("catalogToYaml", () => {
  it("writes a file the catalog loader accepts", () => {
    const artists = [
      { id: "fred-again", name: "Fred again..", popularity: 2 },
      { id: "bjork", name: "Björk", popularity: 1 },
    ];
    const yaml = catalogToYaml(artists, "2026-11-19");
    expect(yaml).toContain("# Imported 2026-11-19.");
    expect(parseCatalog(parse(yaml), "inline")).toEqual(artists);
  });

  it("lists the most popular first, ties by id", () => {
    const yaml = catalogToYaml(
      [
        { id: "small", name: "Small", popularity: 1 },
        { id: "b-tie", name: "B Tie", popularity: 5 },
        { id: "a-tie", name: "A Tie", popularity: 5 },
      ],
      "2026-11-19",
    );
    const ids = parseCatalog(parse(yaml), "inline").map((a) => a.id);
    expect(ids).toEqual(["a-tie", "b-tie", "small"]);
  });
});
