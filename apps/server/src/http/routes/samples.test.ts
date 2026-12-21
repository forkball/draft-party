import type { ArtistSample } from "@draft/api";
import type { FastifyInstance } from "fastify";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { isChristmasSong } from "@draft/catalog/deezer";
import { previewExpiry } from "../../artists/samples.ts";
import { testCatalog } from "../../test/catalog.ts";
import { describeWithDatabase, useTestDatabase } from "../../test/database.ts";
import { buildTestApp, call } from "../../test/http.ts";

const NOW = 1_796_000_000_000;
const preview = (id: number, exp: number) =>
  `https://cdnt-preview.dzcdn.net/api/1/1/${id}.mp3?hdnea=exp=${exp}~acl=/api/1/1/${id}.mp3*~hmac=abc`;

describe("previewExpiry", () => {
  test("reads when a Deezer preview link stops working", () => {
    expect(previewExpiry(preview(1, 1796399819))).toBe(1796399819_000);
    expect(previewExpiry("https://example.com/a.mp3")).toBeUndefined();
  });
});

describe("isChristmasSong", () => {
  test("knows Christmas songs by their title or their album's", () => {
    expect(isChristmasSong("All I Want for Christmas Is You")).toBe(true);
    expect(isChristmasSong("Wonderful Christmastime")).toBe(true);
    expect(isChristmasSong("Happy Xmas (War Is Over)")).toBe(true);
    expect(isChristmasSong("Santa Tell Me")).toBe(true);
    expect(isChristmasSong("Feliz Navidad")).toBe(true);
    expect(isChristmasSong("Let It Snow! Let It Snow! Let It Snow!", "Merry Christmas")).toBe(true);
    expect(isChristmasSong("Snowman", "Everyday Is Christmas")).toBe(true);
  });

  test("plays songs that only sound like it", () => {
    expect(isChristmasSong("Creep", "Pablo Honey")).toBe(false);
    expect(isChristmasSong("Santa Monica")).toBe(false);
    expect(isChristmasSong("Joy to the World")).toBe(false);
    expect(isChristmasSong("Holiday", "Madonna")).toBe(false);
    expect(isChristmasSong("Maxmas")).toBe(false);
  });
});

describeWithDatabase("GET /api/artists/:id/sample", () => {
  // Tests change artists' Deezer pages, and the service keeps Deezer's answers: a new
  // database and app for each test.
  const db = useTestDatabase({ perTest: true });
  let app: FastifyInstance;
  let now = NOW;
  /** Deezer's answers, by artist ID. */
  let answers: Record<number, unknown>;
  /** What the API logs. */
  const lines: string[] = [];
  const deezer = vi.fn(async (input: string | URL | Request) => {
    const id = Number(/artist\/(\d+)\/top/.exec(String(input))![1]);
    const answer = answers[id];
    if (answer === "down") return new Response("", { status: 503 });
    return Response.json(answer ?? { error: { code: 800, message: "no data" } });
  });

  beforeEach(async () => {
    const catalog = testCatalog();
    catalog.artists[0]!.deezer = 399;
    catalog.artists[1]!.deezer = 12;
    catalog.artists[2]!.deezer = 5;
    catalog.artists[4]!.deezer = 7;
    app = buildTestApp(
      db.url,
      { LOG_LEVEL: "warn" },
      {
        catalog,
        clock: () => now,
        deezerFetch: deezer,
        logStream: { write: (line) => lines.push(line) },
      },
    );
    // The first read of the catalog applies it to the database, so tests can change its rows.
    await call(app, null, "GET", "/api/artists");
  });
  afterEach(() => app.close());
  beforeEach(() => {
    now = NOW;
    lines.length = 0;
    deezer.mockClear();
    answers = {
      399: top(399),
      12: {
        data: [
          {
            title: "Untitled",
            link: "https://www.deezer.com/track/1",
            preview: "",
            artist: { id: 12 },
          },
        ],
      },
      5: "down",
      7: top(7),
    };
  });

  /**
   * Their top tracks: one without a preview, one they're only featured on, and a Christmas
   * song.
   */
  function top(artist: number) {
    return {
      data: [
        {
          title: "Creep",
          link: "https://www.deezer.com/track/138547415",
          preview: preview(399, NOW / 1000 + 15 * 60),
          artist: { id: artist },
        },
        {
          title: "No Preview",
          link: "https://www.deezer.com/track/2",
          preview: "",
          artist: { id: artist },
        },
        {
          title: "Their Feature",
          link: "https://www.deezer.com/track/4",
          preview: preview(4, NOW / 1000 + 15 * 60),
          artist: { id: 1000 },
        },
        {
          title: "Last Christmas",
          link: "https://www.deezer.com/track/5",
          preview: preview(5, NOW / 1000 + 15 * 60),
          album: { title: "Last Christmas" },
          artist: { id: artist },
        },
        {
          title: "Karma Police",
          link: "https://www.deezer.com/track/3",
          preview: preview(3, NOW / 1000 + 15 * 60),
          artist: { id: artist },
        },
      ],
    };
  }

  const sample = (id: string) => call(app, null, "GET", `/api/artists/${id}/sample`);

  test("plays the preview of their top track on Deezer, without a token", async () => {
    const response = await sample("artist-1");
    expect(response.statusCode).toBe(200);
    expect(response.json<ArtistSample>()).toEqual({
      previewUrl: preview(399, NOW / 1000 + 15 * 60),
      track: "Creep",
      trackUrl: "https://www.deezer.com/track/138547415",
      source: "deezer",
      // Then the next of their own tracks that have a preview, skipping features and Christmas.
      next: [
        {
          previewUrl: preview(3, NOW / 1000 + 15 * 60),
          track: "Karma Police",
          trackUrl: "https://www.deezer.com/track/3",
          source: "deezer",
        },
      ],
    });
    expect(String(deezer.mock.calls[0]![0])).toMatch(/top\?limit=25$/);
  });

  test("plays at most five tracks", async () => {
    const track = (n: number) => ({
      title: `Track ${n}`,
      link: `https://www.deezer.com/track/${n}`,
      preview: preview(n, NOW / 1000 + 15 * 60),
      artist: { id: 13 },
    });
    answers[13] = { data: [1, 2, 3, 4, 5, 6, 7].map(track) };
    await db.pool.query("update artists set deezer_id = 13 where id = 'artist-1'");
    const body = (await sample("artist-1")).json<ArtistSample>();
    expect([body.track, ...body.next.map((t) => t.track)]).toEqual([
      "Track 1",
      "Track 2",
      "Track 3",
      "Track 4",
      "Track 5",
    ]);
  });

  test("asks Deezer once, until shortly before the link expires", async () => {
    await Promise.all([sample("artist-5"), sample("artist-5")]);
    expect(deezer).toHaveBeenCalledTimes(1);

    // 15 minutes to expire, kept until 3.5 minutes before, so all five tracks can play.
    now = NOW + 11 * 60_000;
    await sample("artist-5");
    expect(deezer).toHaveBeenCalledTimes(1);
    now = NOW + 12 * 60_000;
    await sample("artist-5");
    expect(deezer).toHaveBeenCalledTimes(2);
  });

  test("says when there's no sample, or no artist", async () => {
    // A page without a preview, a deleted page, and an artist with no Deezer page.
    for (const id of ["artist-2", "artist-4"]) {
      expect((await sample(id)).json().error.code, id).toBe("no_sample");
    }
    answers[399] = { error: { code: 800, message: "no data" } };
    await db.pool.query("update artists set deezer_id = 77 where id = 'artist-1'");
    expect((await sample("artist-1")).json().error.code).toBe("no_sample");

    const missing = await sample("nobody");
    expect(missing.statusCode).toBe(404);
    expect(missing.json().error.code).toBe("artist_not_found");
  });

  test("says when Deezer doesn't answer, and tries again next time", async () => {
    const response = await sample("artist-3");
    const warnings = lines.map(
      (line) => JSON.parse(line) as { level: number; msg: string; artistId?: string },
    );
    expect(warnings).toContainEqual(
      expect.objectContaining({
        level: 40,
        msg: "sample from Deezer failed",
        artistId: "artist-3",
      }),
    );
    expect(response.statusCode).toBe(502);
    expect(response.json().error.code).toBe("sample_unavailable");

    answers[5] = top(5);
    expect((await sample("artist-3")).statusCode).toBe(200);
  });

  test("doesn't take Deezer's other errors for no sample", async () => {
    // Too many requests: the artist may well have a sample, so it isn't kept as none.
    answers[21] = { error: { code: 4, message: "Quota limit exceeded" } };
    await db.pool.query("update artists set deezer_id = 21 where id = 'artist-2'");
    const response = await sample("artist-2");
    expect(response.statusCode).toBe(502);
    expect(response.json().error.code).toBe("sample_unavailable");

    answers[21] = top(21);
    expect((await sample("artist-2")).statusCode).toBe(200);
  });
});

describeWithDatabase("GET /api/artists/:id/sample from iTunes", () => {
  const db = useTestDatabase({ perTest: true });
  let app: FastifyInstance;
  let now = NOW;
  /** iTunes's artists, by name, and their songs, by iTunes ID. */
  let artists: Record<string, { artistId: number; artistName: string }[]>;
  let songs: Record<number, unknown[]> | "down";
  const lines: string[] = [];
  const itunes = vi.fn(async (input: string | URL | Request) => {
    if (songs === "down") return new Response("", { status: 403 });
    const url = new URL(String(input));
    if (url.pathname === "/search") {
      return Response.json({ results: artists[url.searchParams.get("term")!] ?? [] });
    }
    return Response.json({ results: songs[Number(url.searchParams.get("id"))] ?? [] });
  });
  const deezer = vi.fn(async () => Response.json({ data: [] }));

  const song = (artistId: number, title: string, extra: Record<string, unknown> = {}) => ({
    wrapperType: "track",
    artistId,
    trackName: title,
    trackViewUrl: `https://music.apple.com/us/song/${encodeURIComponent(title)}`,
    previewUrl: `https://audio-ssl.itunes.apple.com/${encodeURIComponent(title)}.m4a`,
    ...extra,
  });

  beforeEach(async () => {
    now = NOW;
    lines.length = 0;
    itunes.mockClear();
    const catalog = testCatalog();
    catalog.artists[0]!.deezer = 399;
    app = buildTestApp(
      db.url,
      { LOG_LEVEL: "warn", SAMPLE_SOURCE: "itunes" },
      {
        catalog,
        clock: () => now,
        deezerFetch: deezer,
        itunesFetch: itunes,
        logStream: { write: (line) => lines.push(line) },
      },
    );
    await call(app, null, "GET", "/api/artists");
    const name = catalog.artists[0]!.name;
    artists = {
      // Another artist comes first, then the one with exactly the name.
      [name]: [
        { artistId: 1, artistName: `${name} Tribute Band` },
        { artistId: 657515, artistName: name },
      ],
    };
    songs = {
      657515: [
        { wrapperType: "artist", artistId: 657515 },
        song(657515, "Creep"),
        song(657515, "No Preview", { previewUrl: undefined }),
        song(42, "Their Feature"),
        song(657515, "Last Christmas"),
        // The same song on another album.
        song(657515, "Creep", { trackViewUrl: "https://music.apple.com/us/song/creep-live" }),
        song(657515, "Karma Police"),
      ],
    };
  });
  afterEach(() => app.close());

  const sample = (id: string) => call(app, null, "GET", `/api/artists/${id}/sample`);

  test("plays their top songs on iTunes, found by name, Deezer ID or not", async () => {
    const response = await sample("artist-1");
    expect(response.statusCode).toBe(200);
    expect(response.json<ArtistSample>()).toEqual({
      previewUrl: "https://audio-ssl.itunes.apple.com/Creep.m4a",
      track: "Creep",
      trackUrl: "https://music.apple.com/us/song/Creep",
      source: "itunes",
      next: [
        {
          previewUrl: "https://audio-ssl.itunes.apple.com/Karma%20Police.m4a",
          track: "Karma Police",
          trackUrl: "https://music.apple.com/us/song/Karma%20Police",
          source: "itunes",
        },
      ],
    });
    expect(deezer).not.toHaveBeenCalled();
  });

  test("asks iTunes once a day", async () => {
    await Promise.all([sample("artist-1"), sample("artist-1")]);
    expect(itunes).toHaveBeenCalledTimes(2); // The search, then the songs.
    now = NOW + 23 * 60 * 60_000;
    await sample("artist-1");
    expect(itunes).toHaveBeenCalledTimes(2);
    now = NOW + 25 * 60 * 60_000;
    await sample("artist-1");
    expect(itunes).toHaveBeenCalledTimes(4);
  });

  test("has no sample of an artist iTunes doesn't know", async () => {
    expect((await sample("artist-2")).json().error.code).toBe("no_sample");
  });

  test("says when iTunes turns the request away, and tries again next time", async () => {
    const saved = songs;
    songs = "down";
    const response = await sample("artist-1");
    expect(response.statusCode).toBe(502);
    expect(response.json().error.code).toBe("sample_unavailable");
    expect(lines.map((line) => JSON.parse(line) as { msg: string })).toContainEqual(
      expect.objectContaining({ msg: "sample from iTunes failed" }),
    );

    songs = saved;
    expect((await sample("artist-1")).statusCode).toBe(200);
  });
});
