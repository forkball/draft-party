import { describe, expect, test, vi } from "vitest";
import { checkOf, deezerIdsFromLinks, LookupError, matchDeezer, matchKey } from "../src/deezer.ts";

/** A fake service: answers each URL path from `routes`, or with Deezer's "not found". */
function service(routes: Record<string, unknown>) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    const body = routes[url.pathname] ?? { error: { code: 800, message: "no data" } };
    return Response.json(body);
  });
}

const PREVIEW = { data: [{ preview: "https://cdnt-preview.dzcdn.net/x.mp3" }] };
const NO_PREVIEW = { data: [] };

describe("matchKey", () => {
  test("ignores accents, case, punctuation, '&' and a leading 'The'", () => {
    expect(matchKey("Beyoncé")).toBe(matchKey("beyonce"));
    expect(matchKey("The Beatles")).toBe(matchKey("Beatles"));
    expect(matchKey("Simon & Garfunkel")).toBe(matchKey("Simon and Garfunkel"));
    expect(matchKey("JAY-Z")).toBe(matchKey("Jay Z"));
    expect(matchKey("落日飛車")).toBe("落日飛車");
  });
});

describe("deezerIdsFromLinks", () => {
  test("reads artist links, once each", () => {
    expect(
      deezerIdsFromLinks([
        "https://www.deezer.com/artist/399",
        "https://www.deezer.com/en/artist/399",
        "http://deezer.com/artist/12",
        "https://www.deezer.com/album/5",
        "https://open.spotify.com/artist/abc",
      ]),
    ).toEqual([399, 12]);
  });
});

describe("matchDeezer", () => {
  test("takes the search's exact match when nobody comes close, without asking MusicBrainz", async () => {
    const fetchFn = service({
      "/search/artist": {
        data: [
          { id: 9, name: "Radiohead Tribute", nb_fan: 50 },
          { id: 399, name: "Radiohead", nb_fan: 5_000_000 },
          { id: 7, name: "radiohead", nb_fan: 12 },
        ],
      },
      "/artist/399/top": PREVIEW,
    });
    const musicbrainz = service({});
    expect(await matchDeezer("Radiohead", { fetchFn, musicbrainz })).toEqual({
      id: 399,
      preview: true,
      sharedName: false,
    });
    expect(musicbrainz).not.toHaveBeenCalled();
  });

  test("lets MusicBrainz pick between artists who share a name", async () => {
    const fetchFn = service({
      "/search/artist": {
        data: [
          { id: 1, name: "Whitney", nb_fan: 900 },
          { id: 2, name: "Whitney", nb_fan: 500 },
        ],
      },
      "/artist/1/top": PREVIEW,
      // MusicBrainz's link: a dead page, and the real one.
      "/artist/2": { id: 2, name: "Whitney", nb_fan: 500 },
      "/artist/2/top": PREVIEW,
    });
    const musicbrainz = service({
      "/ws/2/artist": { artists: [{ id: "mb-1", name: "Whitney", score: 100 }] },
      "/ws/2/artist/mb-1": {
        relations: [
          { url: { resource: "https://www.deezer.com/artist/404" } },
          { url: { resource: "https://www.deezer.com/artist/2" } },
        ],
      },
    });
    expect(await matchDeezer("Whitney", { fetchFn, musicbrainz })).toEqual({
      id: 2,
      preview: true,
      sharedName: false,
    });
  });

  test("keeps the search's pick, flagged, when MusicBrainz can't tell", async () => {
    const fetchFn = service({
      "/search/artist": {
        data: [
          { id: 1, name: "Mike", nb_fan: 900 },
          { id: 2, name: "Mike", nb_fan: 500 },
        ],
      },
      "/artist/1/top": PREVIEW,
    });
    const musicbrainz = service({ "/ws/2/artist": { artists: [] } });
    expect(await matchDeezer("Mike", { fetchFn, musicbrainz })).toEqual({
      id: 1,
      preview: true,
      sharedName: true,
    });
  });

  test("prefers a MusicBrainz link with a sample to a search match without one", async () => {
    const fetchFn = service({
      "/search/artist": { data: [{ id: 1, name: "Cortex", nb_fan: 10 }] },
      "/artist/1/top": NO_PREVIEW,
      "/artist/5": { id: 5, name: "Cortex", nb_fan: 13_000 },
      "/artist/5/top": PREVIEW,
    });
    const musicbrainz = service({
      "/ws/2/artist": { artists: [{ id: "mb-5", name: "Cortex", score: 95 }] },
      "/ws/2/artist/mb-5": {
        relations: [{ url: { resource: "https://www.deezer.com/artist/5" } }],
      },
    });
    expect(await matchDeezer("Cortex", { fetchFn, musicbrainz })).toMatchObject({
      id: 5,
    });
  });

  test("keeps a page without a sample, and says when nothing matched", async () => {
    const soundtrack = service({
      "/search/artist": { data: [{ id: 8, name: "Over the Garden Wall", nb_fan: 1400 }] },
      "/artist/8/top": NO_PREVIEW,
    });
    const nothing = service({ "/ws/2/artist": { artists: [] } });
    expect(
      await matchDeezer("Over The Garden Wall", { fetchFn: soundtrack, musicbrainz: nothing }),
    ).toEqual({ id: 8, preview: false, sharedName: false });

    const empty = service({ "/search/artist": { data: [{ id: 3, name: "Someone Else" }] } });
    expect(await matchDeezer("Nobody", { fetchFn: empty, musicbrainz: nothing })).toEqual({
      id: null,
      preview: false,
      sharedName: false,
    });
  });

  test("says when an error is worth retrying", async () => {
    const quota = service({ "/search/artist": { error: { code: 4, message: "Quota limit" } } });
    await expect(matchDeezer("Queen", { fetchFn: quota })).rejects.toMatchObject({
      retry: true,
    });

    const broken = vi.fn(async () => new Response("", { status: 400 }));
    const error = await matchDeezer("Queen", { fetchFn: broken }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LookupError);
    expect(error).toMatchObject({ retry: false });
  });
});

describe("checkOf", () => {
  test("flags a guess among namesakes, and a page with nothing to play", () => {
    expect(checkOf({ id: 399, preview: true, sharedName: false })).toBeNull();
    expect(checkOf({ id: 399, preview: true, sharedName: true })).toBe("shared-name");
    expect(checkOf({ id: 399, preview: false, sharedName: false })).toBe("no-sample");
    expect(checkOf({ id: null, preview: false, sharedName: false })).toBeNull();
  });
});
