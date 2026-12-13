import { describe, expect, test, vi } from "vitest";
import { LookupError } from "../src/deezer.ts";
import {
  backfillTargets,
  findArtist,
  decadesOf,
  earliestYear,
  reissueOf,
  songName,
  topTrackYears,
} from "../src/years.ts";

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

/** A MusicBrainz ID for the artist with the name. */
const mbid = (name: string) => `id-${name.toLowerCase().replaceAll(" ", "-")}`;

/** A recording of a song on one release, by default an official album credited to the artist. */
interface Recording {
  date: string;
  title?: string;
  /** Who the release is credited to, by name. */
  artist?: string;
  status?: string;
  type?: string;
  secondary?: string[];
}

/**
 * Answers MusicBrainz's artist search, recording search and ISRC lookups from the lists given.
 * The artist search finds `artists`, or else `artist`, and an artist's relations are the bands
 * they were in. A recording search returns the first
 * `page` of the song's recordings, in the order given, that were out in the query's
 * `firstreleasedate` range and are on a release credited to an artist it names by ID.
 */
function musicBrainz({
  artist = "The Smiths",
  artists = [{ name: artist }],
  songs = {},
  isrcs = {},
  page = 100,
}: {
  artist?: string;
  artists?: {
    name: string;
    id?: string;
    type?: string;
    begin?: string;
    score?: number;
    /** The bands they were members of, by name. */
    bands?: string[];
  }[];
  songs?: Record<string, Recording[]>;
  isrcs?: Record<string, string[]>;
  page?: number;
}) {
  return vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    if (url.pathname === "/ws/2/artist") {
      return Response.json({
        artists: artists.map((a) => ({
          id: a.id ?? mbid(a.name),
          score: a.score ?? 100,
          name: a.name,
          type: a.type ?? "Group",
          "life-span": { begin: a.begin },
        })),
      });
    }
    const lookup = /^\/ws\/2\/artist\/(.+)$/.exec(url.pathname);
    if (lookup) {
      const found = artists.find((a) => (a.id ?? mbid(a.name)) === lookup[1]);
      if (!found) return musicBrainzNotFound();
      return Response.json({
        relations: [
          ...(found.bands ?? []).map((band) => ({
            type: "member of band",
            direction: "forward",
            artist: { id: mbid(band) },
          })),
          // A band's member is related backward, and isn't one of its bands.
          { type: "member of band", direction: "backward", artist: { id: mbid("A Member") } },
          { type: "parent", direction: "backward", artist: { id: mbid("A Parent") } },
        ],
      });
    }
    if (url.pathname === "/ws/2/recording") {
      const query = url.searchParams.get("query") ?? "";
      const named = [...query.matchAll(/recording:"(.*?)"/g)].map((m) => m[1]!);
      const ids = [...query.matchAll(/arid:(\S+?)[ )]/g)].map((m) => m[1]);
      // Dates compare as strings, as MusicBrainz compares them.
      const range = /firstreleasedate:(?:\{\*|\[(\d+)) TO (\d+)\}/.exec(query);
      const matching = named.flatMap((song) =>
        (songs[song] ?? [])
          .filter(
            (r) =>
              ids.includes(mbid(r.artist ?? artist)) &&
              (!range || ((range[1] === undefined || r.date >= range[1]) && r.date < range[2]!)),
          )
          .map((r) => ({ ...r, title: r.title ?? song })),
      );
      return Response.json({
        count: matching.length,
        recordings: matching.slice(0, page).map((r) => ({
          title: r.title,
          releases: [
            {
              status: r.status ?? "Official",
              date: r.date,
              "artist-credit": [{ artist: { id: mbid(r.artist ?? artist) } }],
              "release-group": {
                "primary-type": r.type ?? "Album",
                "secondary-types": r.secondary ?? [],
              },
            },
          ],
        })),
      });
    }
    const dates = isrcs[url.pathname.replace("/ws/2/isrc/", "")];
    if (dates)
      return Response.json({ recordings: dates.map((d) => ({ "first-release-date": d })) });
    return musicBrainzNotFound();
  });
}

/** The query of a recording search for the songs by the artist on their original releases. */
const search = (songs: string | string[], artist: string, more = "") => {
  const names = [songs].flat().map((song) => `recording:"${song}"`);
  return (
    `${names.length > 1 ? `(${names.join(" OR ")})` : names[0]} AND (arid:${mbid(artist)})` +
    ` AND status:official AND (primarytype:album OR primarytype:single OR primarytype:ep)${more}`
  );
};

/** The artist's top tracks and their years. */
const tracksOf = async (...args: Parameters<typeof topTrackYears>) =>
  (await topTrackYears(...args))?.tracks;

/** The queries of the recording searches made of `musicbrainz`, in order. */
const recordingSearches = (musicbrainz: ReturnType<typeof musicBrainz>) =>
  musicbrainz.mock.calls
    .map(([url]) => new URL(String(url)))
    .filter((url) => url.pathname === "/ws/2/recording")
    .map((url) => url.searchParams.get("query"));

const smiths = { id: SMITHS, name: "The Smiths" };

describe("songName", () => {
  test("leaves out version notes and featured artists", () => {
    expect(songName("Smalltown Boy (feat. Perfume Genius)")).toBe("Smalltown Boy");
    // Brackets before the name are part of it.
    expect(songName("(The Best Part Of) Breakin' Up")).toBe("(The Best Part Of) Breakin' Up");
    expect(songName("(I Can't Get No) Satisfaction (Mono)")).toBe("(I Can't Get No) Satisfaction");
    expect(songName("No Diggity feat. Dr. Dre")).toBe("No Diggity");
    expect(songName("Dracula (with JENNIE)")).toBe("Dracula");
    expect(songName("Hey Jude - Remastered 2015")).toBe("Hey Jude");
    expect(songName("Dancing with Myself")).toBe("Dancing with Myself");
  });
});

describe("findArtist", () => {
  test("starts when a group formed, or a person turned 10", async () => {
    const group = musicBrainz({ artists: [{ name: "Jamiroquai", begin: "1992" }] });
    expect(await findArtist(group, "Jamiroquai")).toEqual({
      ids: [mbid("Jamiroquai")],
      start: 1992,
    });
    const person = musicBrainz({
      artists: [{ name: "Brenda Lee", type: "Person", begin: "1944-12-11" }],
    });
    expect((await findArtist(person, "Brenda Lee")).start).toBe(1954);
  });

  test("is every artist with the name, from the earliest start, ignoring weak matches", async () => {
    const found = musicBrainz({
      artists: [
        { name: "Black", id: "b1", begin: "1981" },
        { name: "Black", id: "b2", begin: "1995" },
        { name: "Black Sabbath", begin: "1968" },
        { name: "Black", id: "b3", begin: "1950", score: 50 },
        { name: "Black", id: "b4" },
      ],
    });
    expect(await findArtist(found, "Black")).toEqual({ ids: ["b1", "b2", "b4"], start: 1981 });
  });

  test("includes the bands they were members of", async () => {
    const found = musicBrainz({
      artists: [{ name: "Jimi Hendrix", type: "Person", bands: ["The Jimi Hendrix Experience"] }],
    });
    expect((await findArtist(found, "Jimi Hendrix")).ids).toEqual([
      mbid("Jimi Hendrix"),
      mbid("The Jimi Hendrix Experience"),
    ]);
  });

  test("doesn't look up the bands of a group", async () => {
    const found = musicBrainz({ artists: [{ name: "Queen", type: "Group", bands: ["Other"] }] });
    expect((await findArtist(found, "Queen")).ids).toEqual([mbid("Queen")]);
    const lookups = found.mock.calls.filter(([url]) => String(url).includes("/ws/2/artist/"));
    expect(lookups).toEqual([]);
  });

  test("has no start when MusicBrainz doesn't say, and no IDs when it has no such artist", async () => {
    const found = musicBrainz({ artists: [{ name: "Q" }] });
    expect(await findArtist(found, "Q")).toEqual({ ids: [mbid("Q")], start: null });
    expect(await findArtist(musicBrainz({ artists: [] }), "Q")).toEqual({ ids: [], start: null });
  });
});

describe("topTrackYears", () => {
  test("dates each of the artist's own top tracks by the song's first original release", async () => {
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: {
        data: [
          { id: 1, title: "There Is a Light That Never Goes Out", artist: smiths },
          // Only featured on it.
          { id: 2, title: "Someone Else's Song", artist: { id: 99, name: "Someone" } },
          // A Christmas song, as samples skip.
          { id: 6, title: "Snowflake", artist: smiths, album: { title: "A Christmas Gift" } },
          { id: 3, title: "How Soon Is Now?", artist: smiths },
          { id: 4, title: "Panic (feat. Someone New)", artist: smiths },
          { id: 5, title: "Unknown", artist: smiths },
        ],
      },
      // On a compilation: the search finds the original.
      "/track/1": { release_date: "2008-10-27", isrc: "GBAHT1100001" },
      // The search finds nothing: the ISRC decides, or else Deezer's date.
      "/track/3": { release_date: "1984-11-05", isrc: "GBAHT1100003" },
      // A later version with a featured artist: the search finds the song's first.
      "/track/4": { release_date: "2024-01-01" },
      "/track/5": { release_date: "0000-00-00" },
    });
    const musicbrainz = musicBrainz({
      songs: {
        "There Is a Light That Never Goes Out": [
          { date: "2011-10-03" },
          { date: "1986-06-16" },
          // Not the song, or not the artist.
          { date: "1980", title: "There Is a Light (Demo Mix)" },
          { date: "1979", artist: "A Cover Band" },
          // Not an original release: whatever the titles say, MusicBrainz says what they are.
          { date: "1978", secondary: ["Compilation"] },
          { date: "1977", secondary: ["Live"] },
          { date: "1976", type: "Other" },
          { date: "1976", secondary: ["Soundtrack", "Compilation"] },
          { date: "1975", status: "Bootleg" },
        ],
        Panic: [{ date: "1986-07-21" }],
      },
    });
    expect(await tracksOf(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "There Is a Light That Never Goes Out", year: 1986 },
      { title: "How Soon Is Now?", year: 1984 },
      { title: "Panic (feat. Someone New)", year: 1986 },
      { title: "Unknown", year: null },
    ]);
    for (const skipped of ["/track/2", "/track/6"]) {
      expect(fetchFn).not.toHaveBeenCalledWith(expect.stringContaining(skipped), expect.anything());
    }
    // Only the track the search found nothing for, and that has one, has its ISRC looked up.
    const isrcLookups = musicbrainz.mock.calls.filter(([url]) => String(url).includes("/isrc/"));
    expect(isrcLookups.map(([url]) => String(url))).toEqual([
      expect.stringContaining("GBAHT1100003"),
    ]);
  });

  test("never counts a reissue's date", async () => {
    const beatles = { id: SMITHS, name: "The Beatles" };
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: {
        data: [
          { id: 1, title: "Hey Jude (Remastered 2015)", artist: beatles },
          { id: 2, title: "Let It Be (Remastered 2009)", artist: beatles },
          { id: 3, title: "Come Together (Remaster)", artist: beatles },
        ],
      },
      // Deezer dates all three by their remaster.
      "/track/1": { release_date: "2015-11-06", isrc: "GBUM71505078" },
      "/track/2": { release_date: "2009-09-09", isrc: "GBAYE0601713" },
      "/track/3": { release_date: "2009-09-09" },
    });
    const musicbrainz = musicBrainz({
      artist: "The Beatles",
      songs: {
        "Hey Jude": [{ date: "2019-04" }, { date: "1968-08-26" }],
        "Come Together": [{ date: "1969-09-26" }],
      },
      // The search doesn't find "Let It Be", and its ISRC is the remaster's own: no year.
      isrcs: { GBAYE0601713: ["2009-09-09"] },
    });
    expect(await tracksOf(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "Hey Jude (Remastered 2015)", year: 1968 },
      { title: "Let It Be (Remastered 2009)", year: null },
      { title: "Come Together (Remaster)", year: 1969 },
    ]);
  });

  test("searches again for recordings before the earliest a page of them found", async () => {
    const zeppelin = { id: SMITHS, name: "Led Zeppelin" };
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: {
        data: [
          { id: 1, title: "Stairway to Heaven (Remaster)", artist: zeppelin },
          { id: 2, title: "Kashmir", artist: zeppelin },
        ],
      },
      "/track/1": { release_date: "2012-01-01" },
      "/track/2": { release_date: "1975-02-24" },
    });
    const musicbrainz = musicBrainz({
      artist: "Led Zeppelin",
      artists: [{ name: "Led Zeppelin", begin: "1968" }],
      page: 3,
      songs: {
        // More recordings than a page, and the first page misses the original.
        "Stairway to Heaven": [
          { date: "1990" },
          { date: "1976-10-20" },
          { date: "2007" },
          { date: "1975" },
          { date: "1974" },
          { date: "1972" },
          // A wrong date before the band existed doesn't stop the search at it.
          { date: "1950" },
          { date: "1971-11-08" },
          { date: "1980" },
        ],
        // A page holds them all: no more searches.
        Kashmir: [{ date: "1975-02-24" }, { date: "2003" }],
      },
    });
    expect(await tracksOf(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "Stairway to Heaven (Remaster)", year: 1971 },
      { title: "Kashmir", year: 1975 },
    ]);
    expect(recordingSearches(musicbrainz)).toEqual([
      // Together, the songs have more recordings than a page: each is searched on its own.
      search(["Stairway to Heaven", "Kashmir"], "Led Zeppelin"),
      search("Stairway to Heaven", "Led Zeppelin"),
      search("Stairway to Heaven", "Led Zeppelin", " AND firstreleasedate:[1968 TO 1976}"),
      search("Stairway to Heaven", "Led Zeppelin", " AND firstreleasedate:[1968 TO 1972}"),
      search("Kashmir", "Led Zeppelin"),
    ]);
  });

  test("searches for every song at once when one page holds their recordings", async () => {
    const smithsTop = {
      [`/artist/${SMITHS}/top`]: {
        data: [
          { id: 1, title: "How Soon Is Now?", artist: smiths },
          { id: 2, title: "Panic (Remastered)", artist: smiths },
          { id: 3, title: "Panic", artist: smiths },
        ],
      },
    };
    const musicbrainz = musicBrainz({
      songs: {
        "How Soon Is Now?": [{ date: "1985-01-28" }, { date: "1984-11-05", type: "Single" }],
        Panic: [{ date: "1986-07-21", type: "Single" }],
      },
    });
    const found = await topTrackYears(SMITHS, { fetchFn: service(smithsTop), musicbrainz });
    expect(found?.tracks).toEqual([
      { title: "How Soon Is Now?", year: 1984 },
      { title: "Panic (Remastered)", year: 1986 },
      { title: "Panic", year: 1986 },
    ]);
    // Each song once, and its versions are the same song.
    expect(recordingSearches(musicbrainz)).toEqual([
      search(["How Soon Is Now?", "Panic"], "The Smiths"),
    ]);
    expect(found?.artist).toEqual({ ids: [mbid("The Smiths")], start: null });
  });

  test("searches by the artist it's given instead of finding them", async () => {
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: { data: [{ id: 1, title: "Panic", artist: smiths }] },
    });
    const musicbrainz = musicBrainz({
      songs: { Panic: [{ date: "1986-07-21" }, { date: "1979", artist: "Before The Smiths" }] },
    });
    const artist = { ids: [mbid("The Smiths"), mbid("Before The Smiths")], start: 1982 };
    const found = await topTrackYears(SMITHS, { fetchFn, musicbrainz, artist });
    expect(found).toEqual({ tracks: [{ title: "Panic", year: 1986 }], artist });
    const urls = musicbrainz.mock.calls.map(([url]) => new URL(String(url)).pathname);
    expect(urls).toEqual(["/ws/2/recording"]);
  });

  test("searches for earlier recordings from any year when the career start isn't known", async () => {
    const sinatra = { id: SMITHS, name: "Frank Sinatra" };
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: {
        data: [{ id: 1, title: "Fly Me To The Moon", artist: sinatra }],
      },
      "/track/1": { release_date: "2008-01-01" },
    });
    const musicbrainz = musicBrainz({
      artist: "Frank Sinatra",
      page: 1,
      songs: {
        "Fly Me To The Moon": [
          { date: "1977" },
          { date: "1964-06-09", title: "Fly Me to the Moon (In Other Words)" },
        ],
      },
    });
    expect(await tracksOf(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "Fly Me To The Moon", year: 1964 },
    ]);
    expect(recordingSearches(musicbrainz)).toEqual([
      search("Fly Me To The Moon", "Frank Sinatra"),
      search("Fly Me To The Moon", "Frank Sinatra", " AND firstreleasedate:{* TO 1977}"),
    ]);
  });

  test("searches the releases of every artist with the name", async () => {
    const black = { id: SMITHS, name: "Black" };
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: { data: [{ id: 1, title: "Wonderful Life", artist: black }] },
      "/track/1": { release_date: "2004-01-01" },
    });
    const musicbrainz = musicBrainz({
      artist: "Black",
      artists: [
        { name: "Black", id: "b1", begin: "1981" },
        { name: "Black", id: "b2", begin: "1995" },
      ],
    });
    await topTrackYears(SMITHS, { fetchFn, musicbrainz });
    expect(recordingSearches(musicbrainz)).toEqual([
      expect.stringContaining("AND (arid:b1 OR arid:b2) AND"),
    ]);
  });

  test("counts the releases of the artist's bands, and their own soundtracks", async () => {
    const hendrix = { id: SMITHS, name: "Jimi Hendrix" };
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: {
        data: [
          { id: 1, title: "Purple Haze", artist: hendrix },
          { id: 2, title: "Film Song", artist: hendrix },
        ],
      },
      "/track/1": { release_date: "1997-04-22" },
      "/track/2": { release_date: "2000-01-01" },
    });
    const musicbrainz = musicBrainz({
      artist: "Jimi Hendrix",
      artists: [{ name: "Jimi Hendrix", type: "Person", bands: ["The Jimi Hendrix Experience"] }],
      songs: {
        "Purple Haze": [
          { date: "1988", secondary: ["Compilation"] },
          { date: "1967-03-17", type: "Single", artist: "The Jimi Hendrix Experience" },
        ],
        "Film Song": [
          { date: "1977", secondary: ["Soundtrack"], artist: "Various Artists" },
          { date: "1978", type: "Single", secondary: ["Soundtrack"] },
        ],
      },
    });
    expect(await tracksOf(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "Purple Haze", year: 1967 },
      { title: "Film Song", year: 1978 },
    ]);
    expect(recordingSearches(musicbrainz)[0]).toContain(
      `(arid:${mbid("Jimi Hendrix")} OR arid:${mbid("The Jimi Hendrix Experience")})`,
    );
  });

  test("looks up the ISRC instead when MusicBrainz doesn't have the artist", async () => {
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: { data: [{ id: 1, title: "Song", artist: smiths }] },
      "/track/1": { release_date: "2008-10-27", isrc: "GBAHT1100001" },
    });
    const musicbrainz = musicBrainz({ artists: [], isrcs: { GBAHT1100001: ["1985-02-11"] } });
    expect(await tracksOf(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "Song", year: 1985 },
    ]);
    expect(recordingSearches(musicbrainz)).toEqual([]);
  });

  test("drops years before the artist's career began", async () => {
    const jamiroquai = { id: SMITHS, name: "Jamiroquai" };
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: {
        data: [
          { id: 1, title: "Canned Heat", artist: jamiroquai },
          { id: 2, title: "Old Song", artist: jamiroquai },
        ],
      },
      "/track/1": { release_date: "2006-01-01" },
      "/track/2": { release_date: "1980-01-01" },
    });
    const musicbrainz = musicBrainz({
      artist: "Jamiroquai",
      artists: [{ name: "Jamiroquai", begin: "1992" }],
      // A wrong date on MusicBrainz, before the band existed.
      songs: { "Canned Heat": [{ date: "1984" }, { date: "1999-06-07" }] },
    });
    expect(await tracksOf(SMITHS, { fetchFn, musicbrainz })).toEqual([
      { title: "Canned Heat", year: 1999 },
      { title: "Old Song", year: null },
    ]);
  });

  test("keeps the first five of the artist's own tracks", async () => {
    const data = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      title: `Track ${i + 1}`,
      artist: smiths,
    }));
    const tracks = Object.fromEntries(
      data.map((t) => [`/track/${t.id}`, { release_date: `${2000 + t.id}-01-01` }]),
    );
    const fetchFn = service({ [`/artist/${SMITHS}/top`]: { data }, ...tracks });
    const result = await tracksOf(SMITHS, { fetchFn, musicbrainz: musicBrainz({}) });
    expect(result?.map((t) => t.year)).toEqual([2001, 2002, 2003, 2004, 2005]);
  });

  test("is null when Deezer has no page for the ID", async () => {
    expect(await topTrackYears(SMITHS, { fetchFn: service({}) })).toBeNull();
  });

  test("fails on a MusicBrainz error other than not found, so the caller can retry", async () => {
    const fetchFn = service({
      [`/artist/${SMITHS}/top`]: { data: [{ id: 1, title: "Song", artist: smiths }] },
      "/track/1": { release_date: "2008-10-27", isrc: "GBAHT1100001" },
    });
    const musicbrainz = service({}, () => new Response("busy", { status: 503 }));
    const error = await topTrackYears(SMITHS, { fetchFn, musicbrainz }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(LookupError);
    expect(error).toMatchObject({ retry: true, status: 503 });
  });
});

describe("backfillTargets", () => {
  const artists = [
    { id: "old", name: "Old", popularity: 1, genres: [], deezer: 1, years: [1971, 2005] },
    { id: "new", name: "New", popularity: 1, genres: [], deezer: 2, years: [2010] },
    { id: "none", name: "None", popularity: 1, genres: [], deezer: 3 },
    { id: "no-page", name: "No Page", popularity: 1, genres: [], years: [1960] },
  ];

  test("is the artists with a Deezer ID and no years, or with all, everyone", () => {
    expect(backfillTargets(artists)).toEqual([2]);
    expect(backfillTargets(artists, { all: true })).toEqual([0, 1, 2]);
  });

  test("is the artists named or with a year before the one given", () => {
    expect(backfillTargets(artists, { ids: ["new"] })).toEqual([1]);
    expect(backfillTargets(artists, { before: 2000 })).toEqual([0]);
    expect(backfillTargets(artists, { before: 2000, ids: ["none"] })).toEqual([0, 2]);
  });

  test("fails on an artist the catalog doesn't have with a Deezer ID", () => {
    expect(() => backfillTargets(artists, { ids: ["no-page", "nobody"] })).toThrow(
      "Not in the catalog with a Deezer ID: no-page, nobody",
    );
  });
});
