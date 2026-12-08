import { describe, expect, it, vi } from "vitest";
import {
  fetchLibrary,
  fetchStats,
  fetchTagArtists,
  fetchTopTags,
  popularityOf,
  type LibraryArtist,
} from "../src/lastfm.ts";

describe("fetchTagArtists", () => {
  it("pages through a tag's artists until it has enough", async () => {
    const page = (names: string[]) =>
      Response.json({ topartists: { artist: names.map((name) => ({ name })) } });
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(page(["The Beatles", "The Doors"]))
      .mockResolvedValueOnce(page(["Nina Simone", "The Kinks"]));
    expect(await fetchTagArtists("key", "60s", 3, fetchFn)).toEqual([
      "The Beatles",
      "The Doors",
      "Nina Simone",
    ]);
    const urls = fetchFn.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.map((u) => u.searchParams.get("method"))).toEqual([
      "tag.gettopartists",
      "tag.gettopartists",
    ]);
    expect(urls[0]!.searchParams.get("tag")).toBe("60s");
  });
});

describe("fetchStats", () => {
  const info = (listeners: string, playcount: string) =>
    Response.json({ artist: { stats: { listeners, playcount } } });

  it("reads the artist's listeners and scrobbles", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(info("4200000", "300000000"));
    expect(await fetchStats("key", "JAY-Z", fetchFn)).toEqual({
      listeners: 4200000,
      scrobbles: 300000000,
    });
    const url = new URL(String(fetchFn.mock.calls[0]![0]));
    expect(url.searchParams.get("method")).toBe("artist.getinfo");
    expect(url.searchParams.get("artist")).toBe("JAY-Z");
    expect(url.searchParams.get("api_key")).toBe("key");
  });

  it("encodes a plus twice, or Last.fm reads it as a space", async () => {
    const fetchFn = vi.fn<typeof fetch>().mockResolvedValue(info("4022397", "1"));
    await fetchStats("key", "Florence + the Machine", fetchFn);
    const url = new URL(String(fetchFn.mock.calls[0]![0]));
    expect(url.search).toContain("artist=Florence+%252B+the+Machine");
  });

  it("is zeros for an artist Last.fm doesn't know", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ error: 6, message: "The artist you supplied could not be found" }),
      );
    expect(await fetchStats("key", "Nobody", fetchFn)).toEqual({ listeners: 0, scrobbles: 0 });
  });

  it("reports Last.fm's error message", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 10, message: "Invalid API key" }, { status: 403 }));
    await expect(fetchStats("bad", "Anyone", fetchFn)).rejects.toThrow(
      "Last.fm error 10: Invalid API key",
    );
  });
});

describe("popularityOf", () => {
  it("weighs listeners and scrobbles equally", () => {
    // Fewer listeners who play them four times as much come out level.
    expect(popularityOf({ listeners: 1000, scrobbles: 10_000 })).toBe(3162);
    expect(popularityOf({ listeners: 500, scrobbles: 20_000 })).toBe(3162);
  });

  it("is 0 for an artist Last.fm doesn't know", () => {
    expect(popularityOf({ listeners: 0, scrobbles: 0 })).toBe(0);
  });
});

function libraryPage(artists: LibraryArtist[], totalPages: number) {
  return Response.json({
    topartists: {
      artist: artists.map(({ name, playcount }) => ({ name, playcount: String(playcount) })),
      "@attr": { totalPages: String(totalPages) },
    },
  });
}

describe("fetchLibrary", () => {
  it("pages through every artist the user has played, all time", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(libraryPage([{ name: "A", playcount: 9 }], 2))
      .mockResolvedValueOnce(libraryPage([{ name: "B", playcount: 4 }], 2));
    const pause = vi.fn(() => Promise.resolve());
    const library = await fetchLibrary("key", "someone", fetchFn, pause);

    expect(library).toEqual([
      { name: "A", playcount: 9 },
      { name: "B", playcount: 4 },
    ]);
    expect(pause).toHaveBeenCalledOnce();
    const urls = fetchFn.mock.calls.map(([url]) => new URL(String(url)));
    expect(urls.map((u) => u.searchParams.get("page"))).toEqual(["1", "2"]);
    expect(urls[0]!.searchParams.get("method")).toBe("user.gettopartists");
    expect(urls[0]!.searchParams.get("user")).toBe("someone");
    expect(urls[0]!.searchParams.get("period")).toBe("overall");
  });

  it("reports an unknown user", async () => {
    const fetchFn = vi
      .fn<typeof fetch>()
      .mockResolvedValue(Response.json({ error: 6, message: "User not found" }));
    await expect(fetchLibrary("key", "nobody", fetchFn)).rejects.toThrow("User not found");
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
