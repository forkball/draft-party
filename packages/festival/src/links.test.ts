import { expect, test } from "vitest";
import { deezerArtistUrl, parseDeezerId, spotifySearchUrl } from "./links.ts";

test("reads an ID, or an artist's link", () => {
  for (const text of [
    "399",
    " 399 ",
    "https://www.deezer.com/artist/399",
    "https://www.deezer.com/en/artist/399",
    "https://www.deezer.com/pt-br/artist/399?utm_source=share",
    "deezer.com/artist/399/",
  ]) {
    expect(parseDeezerId(text), text).toBe(399);
  }
});

test("turns away what isn't an artist", () => {
  for (const text of [
    "",
    "0",
    "-5",
    "1.5",
    "https://www.deezer.com/track/399",
    "https://link.deezer.com/s/30abc",
    "https://example.com/artist/399",
    "99999999999999999999",
  ]) {
    expect(parseDeezerId(text), text).toBeUndefined();
  }
});

test("links to the artist's page", () => {
  expect(deezerArtistUrl(399)).toBe("https://www.deezer.com/artist/399");
});

test("searches Spotify for the name, encoded", () => {
  expect(spotifySearchUrl("Simon & Garfunkel")).toBe(
    "https://open.spotify.com/search/Simon%20%26%20Garfunkel",
  );
});
