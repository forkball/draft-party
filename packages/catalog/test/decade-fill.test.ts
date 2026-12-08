import { POOL_DEPTH_PER_PLAYER, TIER_COUNT } from "@draft/game";
import { describe, expect, it, vi } from "vitest";
import {
  DECADE_PLAYERS,
  decadeCounts,
  fillDecades,
  genresOfDecade,
  MIN_PER_DECADE,
  type DecadeArtist,
  type DecadeCandidateInfo,
} from "../src/decade-fill.ts";
import { DECADES } from "@draft/festival";
import type { Genre } from "@draft/festival";
import { DEFAULT_CATALOG_PATH, YamlCatalogSource } from "../src/index.ts";

describe("genresOfDecade", () => {
  it("leaves out genres that came later", () => {
    expect(genresOfDecade(1960)).toEqual(["pop", "rock", "rnb", "folk", "jazz"]);
    expect(genresOfDecade(1970)).toContain("electronic");
    expect(genresOfDecade(1970)).not.toContain("hip-hop");
    expect(genresOfDecade(1990)).toHaveLength(8);
  });
});

describe("decadeCounts", () => {
  it("counts an artist in every decade one of their top tracks came out in", () => {
    const counts = decadeCounts([
      { name: "A", genres: ["rock", "pop"], years: [1965, 1969, 1971] },
      { name: "B", genres: ["jazz"], years: [1959, 1962] },
      { name: "C", genres: ["pop"] },
    ]);
    expect(counts.get(1960)).toEqual({
      total: 2,
      perGenre: new Map([
        ["rock", 1],
        ["pop", 1],
        ["jazz", 1],
      ]),
    });
    expect(counts.get(1970)?.total).toBe(1);
    // Before the first decade a room can draft from.
    expect([...counts.keys()]).toEqual([...DECADES]);
  });

  it("needs 4 players' worth of artists in a decade", () => {
    expect(MIN_PER_DECADE).toBe(TIER_COUNT * POOL_DEPTH_PER_PLAYER * DECADE_PLAYERS);
  });

  it(`gives the committed catalog at least ${MIN_PER_DECADE} artists in every decade`, async () => {
    const counts = decadeCounts(await new YamlCatalogSource(DEFAULT_CATALOG_PATH).getArtists());
    for (const [decade, { total }] of counts) {
      expect(total, `the ${decade}s have too few artists`).toBeGreaterThanOrEqual(MIN_PER_DECADE);
    }
  });
});

/** Artists already filling every decade but 1960, so only it asks for candidates. */
function fullExcept1960(): DecadeArtist[] {
  return DECADES.filter((d) => d !== 1960).flatMap((decade) =>
    genresOfDecade(decade).flatMap((genre) =>
      Array.from({ length: 10 }, (_, i) => ({
        name: `${decade} ${genre} ${i}`,
        genres: [genre],
        years: [decade + 1],
      })),
    ),
  );
}

function lookupFrom(info: Record<string, Genre[]>) {
  return vi.fn(async (name: string): Promise<DecadeCandidateInfo> => ({
    listeners: info[name] ? 1000 : 0,
    genres: info[name] ?? [],
  }));
}

describe("fillDecades", () => {
  it("leaves full decades alone", async () => {
    const candidates = vi.fn(async () => ["Anyone"]);
    const artists = fullExcept1960().concat(
      genresOfDecade(1960).flatMap((genre) =>
        Array.from({ length: 10 }, (_, i) => ({
          name: `1960 ${genre} ${i}`,
          genres: [genre],
          years: [1961],
        })),
      ),
    );
    expect(await fillDecades(artists, { candidates, lookup: lookupFrom({}) })).toEqual([]);
    expect(candidates).not.toHaveBeenCalled();
  });

  it("takes candidates for the genres still short of an even share", async () => {
    const artists: DecadeArtist[] = [
      ...fullExcept1960(),
      { name: "Already In", genres: ["rock"], years: [1965] },
    ];
    // Shares of a target of 10 over the decade's 5 genres: 2 each.
    const info: Record<string, Genre[]> = {
      "Already In": ["rock"],
      "Rock 1": ["rock"],
      "Rock 2": ["rock"],
      "Jazz 1": ["jazz"],
      "Jazz 2": ["jazz"],
      "Jazz 3": ["jazz"],
      "Pop 1": ["pop"],
      "Pop 2": ["pop", "rock"],
      "Folk 1": ["folk"],
      "Folk 2": ["folk"],
      "Soul 1": ["rnb"],
      "Soul 2": ["rnb"],
      Unknown: [],
      "Synth 1": ["electronic"],
    };
    const picks = await fillDecades(artists, {
      target: 10,
      candidates: async () => Object.keys(info),
      lookup: lookupFrom(info),
    });
    expect(picks.map((p) => p.name)).toEqual([
      "Rock 1",
      "Jazz 1",
      "Jazz 2",
      "Pop 1",
      "Pop 2",
      "Folk 1",
      "Folk 2",
      "Soul 1",
      "Soul 2",
    ]);
    expect(picks.every((p) => p.decade === 1960)).toBe(true);
  });

  it("fills a decade from those passed over when a genre runs out, least-represented first", async () => {
    // Only rock and jazz candidates: the other genres can't reach their share of 2.
    const info: Record<string, Genre[]> = {
      "Rock 1": ["rock"],
      "Rock 2": ["rock"],
      "Rock 3": ["rock"],
      "Rock 4": ["rock"],
      "Jazz 1": ["jazz"],
      "Jazz 2": ["jazz"],
      "Jazz 3": ["jazz"],
    };
    const picks = await fillDecades(fullExcept1960(), {
      target: 6,
      candidates: async () => Object.keys(info),
      lookup: lookupFrom(info),
    });
    expect(picks.map((p) => p.name)).toEqual([
      "Rock 1",
      "Rock 2",
      "Jazz 1",
      "Jazz 2",
      "Rock 3",
      "Jazz 3",
    ]);
  });

  it("stops looking after maxLookups", async () => {
    const lookup = lookupFrom({});
    const picks = await fillDecades(fullExcept1960(), {
      target: 10,
      maxLookups: 3,
      candidates: async () => ["A", "B", "C", "D", "E"],
      lookup,
    });
    expect(picks).toEqual([]);
    expect(lookup).toHaveBeenCalledTimes(3);
  });

  it("skips artists under minListeners", async () => {
    const lookup = vi.fn(async (name: string): Promise<DecadeCandidateInfo> => ({
      listeners: name === "Big" ? 2000 : 500,
      genres: ["rock"],
    }));
    const picks = await fillDecades(fullExcept1960(), {
      target: 10,
      minListeners: 1000,
      candidates: async () => ["Small", "Big"],
      lookup,
    });
    expect(picks.map((p) => p.name)).toEqual(["Big"]);
  });
});
