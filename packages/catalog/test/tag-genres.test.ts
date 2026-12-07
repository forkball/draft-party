import { describe, expect, it } from "vitest";
import { genresFromTags } from "../src/tag-genres.ts";

describe("genresFromTags", () => {
  it("maps tags to genres in order, without repeats", () => {
    const { genres } = genresFromTags([
      { name: "Indie Rock", count: 100 },
      { name: "rock", count: 80 },
      { name: "britpop", count: 50 },
    ]);
    expect(genres).toEqual(["indie", "rock"]);
  });

  it("ignores rarely used tags and lists common unmapped ones", () => {
    expect(
      genresFromTags([
        { name: "seen live", count: 100 },
        { name: "pop", count: 60 },
        { name: "jazz", count: 5 },
      ]),
    ).toEqual({ genres: ["pop"], unmapped: ["seen live"] });
  });

  it("keeps at most three genres", () => {
    const { genres } = genresFromTags([
      { name: "indie folk", count: 100 },
      { name: "hip-hop", count: 90 },
      { name: "rnb", count: 80 },
    ]);
    expect(genres).toEqual(["indie", "folk", "hip-hop"]);
  });
});
