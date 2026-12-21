import { expect, test, vi } from "vitest";
import { findITunesArtist, topITunesTracks } from "../src/itunes.ts";

/** A fake iTunes that answers every request with `results`, and records what was asked. */
function itunes(results: unknown[]) {
  return vi.fn(async (_input: string | URL | Request) => Response.json({ results }));
}

test("finds the artist with exactly the name, in the US store", async () => {
  const fetchFn = itunes([
    { artistId: 1, artistName: "Beyoncé Tribute" },
    { artistId: 2, artistName: "BEYONCE" },
  ]);
  expect(await findITunesArtist(fetchFn, "Beyoncé")).toBe(2);
  const url = new URL(String(fetchFn.mock.calls[0]![0]));
  expect(url.pathname).toBe("/search");
  expect(url.searchParams.get("entity")).toBe("musicArtist");
  expect(url.searchParams.get("country")).toBe("US");

  expect(
    await findITunesArtist(itunes([{ artistId: 1, artistName: "Beyoncé Tribute" }]), "Beyoncé"),
  ).toBeNull();
});

test("takes at most the number of songs asked for", async () => {
  const songs = [1, 2, 3].map((n) => ({
    wrapperType: "track",
    artistId: 7,
    trackName: `Song ${n}`,
    trackViewUrl: `https://music.apple.com/us/song/${n}`,
    previewUrl: `https://audio-ssl.itunes.apple.com/${n}.m4a`,
  }));
  const tracks = await topITunesTracks(itunes(songs), 7, 2);
  expect(tracks.map((t) => t.title)).toEqual(["Song 1", "Song 2"]);
});
