import { describe, expect, test } from "vitest";
import { parseChanges, planSuggestionEdit, stillStands } from "./edits.ts";
import type { ArtistRow } from "./rows.ts";

function row(id: string, overrides: Partial<ArtistRow> = {}): ArtistRow {
  return {
    id,
    lastfm_name: id,
    listeners: 100,
    lastfm_genres: [],
    import_deezer_id: null,
    import_deezer_check: null,
    imported: true,
    import_years: [],
    name: null,
    genres: null,
    decades: null,
    tier: null,
    deezer_id: null,
    added: false,
    removed: false,
    ...overrides,
  };
}

const suggestion = (kind: string, fields: Partial<Parameters<typeof planSuggestionEdit>[0]>) => ({
  kind,
  artist_id: null,
  artist_name: null,
  suggested_tier: null,
  ...fields,
});

describe("planSuggestionEdit", () => {
  test("a tier change pins the artist, in the admin's tier if they picked one", () => {
    const plan = planSuggestionEdit(
      suggestion("tier", { artist_id: "a", suggested_tier: 1 }),
      [row("a")],
      3,
    );
    expect(plan).toEqual({ ok: true, value: { artistId: "a", update: { tier: 3 } } });
  });

  test("a tier change or removal needs the artist in the catalog", () => {
    const rows = [row("gone", { imported: false }), row("out", { removed: true })];
    for (const id of ["gone", "out", "missing"]) {
      for (const kind of ["tier", "remove"]) {
        expect(planSuggestionEdit(suggestion(kind, { artist_id: id }), rows, 1)).toEqual({
          ok: false,
          error: "artist_not_found",
        });
      }
    }
  });

  test("a genre change sets the artist's genres, even to the import's, so they stay", () => {
    const rows = [row("a", { lastfm_genres: ["rock", "indie"] })];
    expect(
      planSuggestionEdit(
        suggestion("genres", { artist_id: "a", suggested_genres: ["jazz"] }),
        rows,
        undefined,
      ),
    ).toEqual({ ok: true, value: { artistId: "a", update: { genres: ["jazz"] } } });
    expect(
      planSuggestionEdit(
        suggestion("genres", { artist_id: "a", suggested_genres: ["rock", "indie"] }),
        rows,
        undefined,
      ),
    ).toEqual({ ok: true, value: { artistId: "a", update: { genres: ["rock", "indie"] } } });
    expect(
      planSuggestionEdit(
        suggestion("genres", { artist_id: "b", suggested_genres: ["jazz"] }),
        rows,
        undefined,
      ),
    ).toEqual({ ok: false, error: "artist_not_found" });
  });

  test("an addition creates a new artist, added in a tier", () => {
    expect(planSuggestionEdit(suggestion("add", { artist_name: "Big Thief" }), [], 2)).toEqual({
      ok: true,
      value: {
        artistId: "big-thief",
        create: "Big Thief",
        update: { added: true, removed: false, tier: 2 },
      },
    });
    expect(
      planSuggestionEdit(suggestion("add", { artist_name: "Big Thief" }), [], undefined),
    ).toEqual({ ok: false, error: "tier_required" });
  });

  test("an addition brings back an artist the catalog had, under the suggested name", () => {
    const rows = [row("big-thief", { lastfm_name: "Big Thief", imported: false })];
    const same = planSuggestionEdit(suggestion("add", { artist_name: "Big Thief" }), rows, 2);
    expect(same.ok && same.value).toEqual({
      artistId: "big-thief",
      update: { added: true, removed: false, tier: 2, name: null },
    });
    const respelled = planSuggestionEdit(suggestion("add", { artist_name: "BIG THIEF" }), rows, 2);
    expect(respelled.ok && respelled.value && respelled.value.update.name).toBe("BIG THIEF");
  });

  test("an addition is refused when the catalog has the artist, under any spelling", () => {
    const rows = [row("big-thief-2", { lastfm_name: "Big Thief" })];
    expect(planSuggestionEdit(suggestion("add", { artist_name: "big  thief" }), rows, 1)).toEqual({
      ok: false,
      error: "artist_exists",
    });
  });

  test("something else changes nothing", () => {
    expect(planSuggestionEdit(suggestion("other", {}), [], undefined)).toEqual({
      ok: true,
      value: undefined,
    });
  });
});

describe("stillStands", () => {
  test("is whether every changed field still has the edit's value", () => {
    const changes = parseChanges({ tier: [null, 2], removed: [true, false] });
    expect(stillStands(row("a", { tier: 2 }), changes)).toBe(true);
    expect(stillStands(row("a", { tier: 3 }), changes)).toBe(false);
    expect(stillStands(row("a", { tier: 2, removed: true }), changes)).toBe(false);
  });
});
