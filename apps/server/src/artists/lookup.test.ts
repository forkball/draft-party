import { describe, expect, test, vi } from "vitest";
import { createArtistLookup } from "./lookup.ts";

/** A fake Last.fm and Deezer: answers by method or path, or with Last.fm's "not found". */
function services(routes: Record<string, unknown>) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const key = url.searchParams.get("method") ?? url.pathname;
    const body = routes[key];
    if (body instanceof Error) throw body;
    return Response.json(
      body ?? { error: 6, message: "The artist you supplied could not be found" },
    );
  });
}

const KNOWN = {
  "artist.getinfo": { artist: { stats: { listeners: "459480", playcount: "18379200" } } },
  "artist.gettoptags": {
    toptags: {
      tag: [
        // "singer-songwriter" counts as folk.
        { name: "singer-songwriter", count: 100 },
        { name: "indie folk", count: 80 },
        { name: "folk", count: 60 },
      ],
    },
  },
  "/search/artist": { data: [{ id: 1182, name: "Cameron Winter", nb_fan: 5000 }] },
  "/artist/1182/top": { data: [{ preview: "https://cdnt-preview.dzcdn.net/x.mp3" }] },
};

describe("createArtistLookup", () => {
  test("gets popularity and genres from Last.fm, and their Deezer page", async () => {
    const fetchFn = services(KNOWN);
    const lookUp = createArtistLookup({ apiKey: "key", fetchFn });
    expect(await lookUp("Cameron Winter")).toEqual({
      // √(459,480 listeners × 18,379,200 scrobbles)
      listeners: 2906007,
      genres: ["folk", "indie"],
      deezer: 1182,
      deezerCheck: null,
    });
  });

  test("is null for an artist Last.fm doesn't know", async () => {
    const lookUp = createArtistLookup({ apiKey: "key", fetchFn: services({}) });
    expect(await lookUp("Nobody Knows")).toBeNull();
  });

  test("is null without a key, asking nobody", async () => {
    const fetchFn = services(KNOWN);
    expect(await createArtistLookup({ apiKey: undefined, fetchFn })("Cameron Winter")).toBeNull();
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test("reports a Last.fm failure, and is null", async () => {
    const failure = new Error("Last.fm is down");
    const onError = vi.fn();
    const lookUp = createArtistLookup({
      apiKey: "key",
      fetchFn: services({ "artist.getinfo": failure }),
    });
    expect(await lookUp("Cameron Winter", onError)).toBeNull();
    expect(onError).toHaveBeenCalledWith(failure);
  });

  test("keeps Last.fm's answer when Deezer fails, without a page", async () => {
    const onError = vi.fn();
    const lookUp = createArtistLookup({
      apiKey: "key",
      fetchFn: services({ ...KNOWN, "/search/artist": new Error("Deezer is down") }),
    });
    expect(await lookUp("Cameron Winter", onError)).toEqual({
      listeners: 2906007,
      genres: ["folk", "indie"],
      deezer: null,
      deezerCheck: null,
    });
    expect(onError).toHaveBeenCalledOnce();
  });
});
