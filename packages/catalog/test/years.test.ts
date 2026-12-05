import { describe, expect, test, vi } from "vitest";
import { LookupError } from "../src/deezer.ts";
import { decadesOf, earliestYear, reissueOf, topTrackYears } from "../src/years.ts";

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

describe("reissueOf", () => {
  test("reads the song's title and the remaster's year", () => {
    expect(reissueOf("Hey Jude (Remastered 2015)")).toEqual({ title: "Hey Jude", year: 2015 });
    expect(reissueOf("Dreams - 2004 Remaster")).toEqual({ title: "Dreams", year: 2004 });
    expect(reissueOf("Stairway to Heaven (Remaster)")).toEqual({
      title: "Stairway to Heaven",
      year: null,
    });
    expect(reissueOf("Wonderful Christmastime (Edited Version / Remastered 2011)")).toEqual({
      title: "Wonderful Christmastime",
      year: 2011,
    });
    expect(reissueOf("Smooth Criminal (Remastered Radio Edit)")).toEqual({
      title: "Smooth Criminal",
      year: null,
    });
  });

  test("knows live recordings and other editions", () => {
    expect(
      reissueOf(
        "While My Guitar Gently Weeps (Live from Madison Square Garden, New York, U.S.A, 1971 / Remastered 2009)",
      ),
    ).toEqual({ title: "While My Guitar Gently Weeps", year: 1971 });
    expect(reissueOf("Hallelujah - Live")).toEqual({ title: "Hallelujah", year: null });
    expect(reissueOf("Song [Live at Wembley]")).toEqual({ title: "Song", year: null });
    expect(reissueOf("Dreams (Deluxe Edition)")).toEqual({ title: "Dreams", year: null });
    expect(reissueOf("Song (Expanded Edition)")).toEqual({ title: "Song", year: null });
    expect(reissueOf("Song (20th Anniversary Edition) [2019 Reissue]")).toEqual({
      title: "Song",
      year: 2019,
    });
  });

  test("knows remixes and re-recordings", () => {
    expect(reissueOf("Smalltown Boy (Arnaud Rebotini Remix)")).toEqual({
      title: "Smalltown Boy",
      year: null,
    });
    expect(reissueOf("Return of the Mack (C&J Extended Mix)")).toEqual({
      title: "Return of the Mack",
      year: null,
    });
    expect(reissueOf("You've Lost That Lovin' Feelin' (Re-Recorded In Stereo)")).toEqual({
      title: "You've Lost That Lovin' Feelin'",
      year: null,
    });
    expect(reissueOf("It's My Party (Rerecorded)")).toEqual({ title: "It's My Party", year: null });
    expect(reissueOf("Take On Me - 2017 Remix")).toEqual({ title: "Take On Me", year: 2017 });
  });

  test("is null for a title that isn't a reissue", () => {
    expect(reissueOf("Yellow")).toBeNull();
    expect(reissueOf("1979")).toBeNull();
    // The words count only after the song's name.
    expect(reissueOf("Live Forever")).toBeNull();
    expect(reissueOf("Live and Let Die")).toBeNull();
    expect(reissueOf('Danger Zone (From "Top Gun" Original Soundtrack)')).toBeNull();
    expect(reissueOf("Smooth Criminal (Radio Edit)")).toBeNull();
    expect(reissueOf("Song (Alive Edit)")).toBeNull();
    expect(reissueOf("Remix Me")).toBeNull();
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
          { id: 3, title: "How Soon Is Now?", artist: { id: SMITHS } },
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
      { title: "How Soon Is Now?", year: 1984 },
      { title: "Unknown", year: null },
    ]);
    expect(fetchFn).not.toHaveBeenCalledWith(
      expect.stringContaining("/track/2"),
      expect.anything(),
    );
    expect(musicbrainz).toHaveBeenCalledTimes(2);
  });

  test("never counts a reissue's date", async () => {
    const BEATLES = 1;
    const fetchFn = service({
      [`/artist/${BEATLES}/top`]: {
        data: [
          {
            id: 1,
            title: "Hey Jude (Remastered 2015)",
            artist: { id: BEATLES, name: "The Beatles" },
          },
          {
            id: 2,
            title: "Let It Be (Remastered 2009)",
            artist: { id: BEATLES, name: "The Beatles" },
          },
          {
            id: 3,
            title: "Come Together (Remaster)",
            artist: { id: BEATLES, name: "The Beatles" },
          },
        ],
      },
      // Deezer dates all three by their remaster.
      "/track/1": { release_date: "2015-11-06", isrc: "GBUM71505078" },
      "/track/2": { release_date: "2009-09-09", isrc: "GBAYE0601713" },
      "/track/3": { release_date: "2009-09-09" },
    });
    const musicbrainz = vi.fn(async (input: string | URL | Request) => {
      const url = new URL(String(input));
      // The ISRCs are the remasters' own.
      if (url.pathname === "/ws/2/isrc/GBUM71505078") {
        return Response.json({ recordings: [{ "first-release-date": "2015-11-06" }] });
      }
      if (url.pathname === "/ws/2/isrc/GBAYE0601713") {
        return Response.json({ recordings: [{ "first-release-date": "2009-09-09" }] });
      }
      const query = url.searchParams.get("query") ?? "";
      const recording = (title: string, date: string, artist = "The Beatles", score = 100) => ({
        score,
        title,
        "first-release-date": date,
        "artist-credit": [{ name: artist }],
      });
      if (query.startsWith('recording:"Hey Jude"')) {
        return Response.json({
          recordings: [
            recording("Hey Jude", "2019-04"),
            recording("Hey Jude", "1968-08-26"),
            // Not the song, or not the artist.
            recording("Hey Jude (live)", "1965"),
            recording("Hey Jude", "1964", "Some Cover Band"),
            recording("Hey Jude", "1963", "The Beatles", 60),
          ],
        });
      }
      // The search doesn't find the original: only the remaster's year is left.
      if (query.startsWith('recording:"Let It Be"')) return Response.json({ recordings: [] });
      if (query.startsWith('recording:"Come Together"')) {
        return Response.json({ recordings: [recording("Come Together", "1969-09-26")] });
      }
      return musicBrainzNotFound();
    });
    expect(await topTrackYears(BEATLES, { fetchFn, musicbrainz })).toEqual([
      { title: "Hey Jude (Remastered 2015)", year: 1968 },
      { title: "Let It Be (Remastered 2009)", year: null },
      { title: "Come Together (Remaster)", year: 1969 },
    ]);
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
