import { expect, test, vi } from "vitest";
import { createYearsLookup } from "./years.ts";

test("looks up years like the years backfill: the artist's own top tracks", async () => {
  const fetchFn = vi.fn(async (input: string | URL | Request) => {
    const path = new URL(String(input)).pathname;
    if (path === "/artist/71668762/top") {
      return Response.json({
        data: [{ id: 1, title: "Love Takes Miles", artist: { id: 71668762 } }],
      });
    }
    if (path === "/track/1") return Response.json({ release_date: "2024-12-06" });
    return Response.json({ error: { code: 800, message: "no data" } });
  });
  const lookUp = createYearsLookup({ fetchFn, musicbrainz: fetchFn });
  expect(await lookUp(71668762)).toEqual([2024]);
  expect(await lookUp(1)).toBeNull();
});
