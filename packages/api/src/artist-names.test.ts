import { describe, expect, test } from "vitest";
import { lastfmArtistName } from "./artist-names.ts";

describe("lastfmArtistName", () => {
  test.each([
    ["https://www.last.fm/music/Cameron+Winter", "Cameron Winter"],
    ["last.fm/music/Cameron+Winter", "Cameron Winter"],
    ["  https://www.last.fm/music/L%C3%BCcy  ", "Lücy"],
    ["https://www.last.fm/music/Florence+%2B+the+Machine", "Florence + the Machine"],
    ["https://www.last.fm/de/music/Radiohead/+wiki", "Radiohead"],
    ["https://www.last.fm/music/+noredirect/Black", "Black"],
    ["https://www.last.fm/music/Geese/Getting+Killed", "Geese"],
    ["https://m.last.fm/music/Big+Thief", "Big Thief"],
    ["http://www.lastfm.de/music/Kraftwerk", "Kraftwerk"],
  ])("reads %s as %s", (link, name) => {
    expect(lastfmArtistName(link)).toBe(name);
  });

  test.each([
    "Cameron Winter",
    "Radiohead",
    "https://www.deezer.com/artist/399",
    "https://notlast.fm/music/Radiohead",
    "https://www.last.fm/user/someone",
    "https://www.last.fm/music/",
    "https://www.last.fm/music/%E0%A4%A",
  ])("isn't a Last.fm artist: %s", (text) => {
    expect(lastfmArtistName(text)).toBeNull();
  });
});
