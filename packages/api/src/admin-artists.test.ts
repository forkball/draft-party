import { describe, expect, test } from "vitest";
import { AddArtistRequestSchema } from "./admin-artists.ts";

describe("AddArtistRequestSchema", () => {
  test("takes a name, or reads it from a Last.fm link", () => {
    expect(AddArtistRequestSchema.parse({ name: " Big Thief " })).toEqual({ name: "Big Thief" });
    expect(
      AddArtistRequestSchema.parse({ name: "https://www.last.fm/music/Cameron+Winter", tier: 5 }),
    ).toEqual({ name: "Cameron Winter", tier: 5 });
  });

  test("checks the name read from a link like any other", () => {
    const tooLong = `https://www.last.fm/music/${"a".repeat(101)}`;
    expect(AddArtistRequestSchema.safeParse({ name: tooLong }).success).toBe(false);
  });
});
