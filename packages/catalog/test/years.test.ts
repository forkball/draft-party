import { describe, expect, test, vi } from "vitest";
import { LookupError } from "../src/deezer.ts";
import { decadesOf, earliestYear, topTrackYears } from "../src/years.ts";

/** A fake service: answers each URL path from `routes`, or with `missing`. */
function service(
  routes: Record<string, unknown>,
  missing: () => Response = () => Response.json({ error: { code: 800, message: "no data" } }),
) {
  return vi.fn(async (input: string | URL | Request) => {
    const body = routes[new URL(String(input)).pathname];
    return body === undefined ? missing() : Response.json(body);
  });
}
const musicBrainzNotFound = () => Response.json({ error: "Not Found" }, { status: 404 });

const SMITHS = 1297;

describe("earliestYear", () => {
  test("takes the earliest year, ignoring placeholders and missing dates", () => {
    expect(earliestYear(["2008-10-27", "1986-06-16", "1986"])).toBe(1986);
    expect(earliestYear(["0000-00-00", undefined, "2001-03-05"])).toBe(2001);
    expect(earliestYear(["0000-00-00", "", undefined])).toBeNull();
  });
});

describe("decadesOf", () => {
  test("gives each decade once, earliest first", () => {
    expect(decadesOf([1986, 2008, 1984, 1990, 2000])).toEqual([1980, 1990, 2000]);
    expect(decadesOf([])).toEqual([]);
  });
});

describe("topTrackYears", () => {
  test("dates the artist's own top tracks by when they first came out", async () => {
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: {
        data: [
          { id: 1, title: "There Is a Light That Never Goes Out", artist: { id: SMITHS } },
          // Only featured on it.
          { id: 2, title: "Someone Else's Song", artist: { id: 99 } },
          { id: 3, title: "How Soon Is Now? (2008 Remaster)", artist: { id: SMITHS } },
          { id: 4, title: "Unknown", artist: { id: SMITHS } },
        ],
      },
      // A remaster: MusicBrainz knows the original.
      "/track/1": { release_date: "2008-10-27", isrc: "GBAHT1100001" },
      // MusicBrainz doesn't have the ISRC: Deezer's date stands.
      "/track/3": { release_date: "1984-11-05", isrc: "GBAHT1100003" },
      // No date and no ISRC.
      "/track/4": { release_date: "0000-00-00" },
    });
    const musicbrainz = service(
      {
        "/ws/2/isrc/GBAHT1100001": {
          recordings: [{ "first-release-date": "1986-06-16" }, {}],
        },
      },
      musicBrainzNotFound,
    );
    expect(await topTrackYears(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "There Is a Light That Never Goes Out", year: 1986 },
      { title: "How Soon Is Now? (2008 Remaster)", year: 1984 },
      { title: "Unknown", year: null },
    ]);
    expect(fetchFn).not.toHaveBeenCalledWith(
      expect.stringContaining("/track/2"),
      expect.anything(),
    );
    expect(musicbrainz).toHaveBeenCalledTimes(2);
  });

  test("keeps the first five of the artist's own tracks", async () => {
    const data = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      title: `Track ${i + 1}`,
      artist: { id: SMITHS },
    }));
    const tracks = Object.fromEntries(
      data.map((t) => [`/track/${t.id}`, { release_date: `${2000 + t.id}-01-01` }]),
    );
    const fetchFn = service({ [`/artist/${SMITHS}/top`]: { data }, ...tracks });
    const result = await topTrackYears(SMITHS, { fetchFn, musicbrainz: service({}) });
    expect(result?.map((t) => t.year)).toEqual([2001, 2002, 2003, 2004, 2005]);
  });

  test("is null when Deezer has no page for the ID", async () => {
    expect(await topTrackYears(SMITHS, { fetchFn: service({}) })).toBeNull();
  });

  test("fails on a MusicBrainz error other than not found, so the caller can retry", async () => {
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: { data: [{ id: 1, title: "Song", artist: { id: SMITHS } }] },
      "/track/1": { release_date: "2008-10-27", isrc: "GBAHT1100001" },
    });
    const musicbrainz = service({}, () => new Response("busy", { status: 503 }));
    const error = await topTrackYears(SMITHS, { fetchFn, musicbrainz }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LookupError);
    expect(error).toMatchObject({ retry: true, status: 503 });
  });
});
