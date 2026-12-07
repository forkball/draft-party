import { describe, expect, test } from "vitest";
import {
  HOUR_MS,
  MAX_PLAYERS,
  shortestWindowHours,
  SubmitBallotRequestSchema,
  UpdateVotingRequestSchema,
} from "./index.ts";

const id = (n: number) => `0190a8f2-3c4d-7e5f-8a9b-${String(n).padStart(12, "0")}`;

describe("SubmitBallotRequestSchema", () => {
  // The server checks a ballot against the room's lineups. This only caps its size.
  const ids = (count: number) => Array.from({ length: count }, (_, i) => id(i + 1));

  test(`takes 1 to ${MAX_PLAYERS} player IDs`, () => {
    expect(SubmitBallotRequestSchema.safeParse({ ranking: ids(1) }).success).toBe(true);
    expect(SubmitBallotRequestSchema.safeParse({ ranking: ids(MAX_PLAYERS) }).success).toBe(true);
  });

  test.each([
    { body: {}, why: "no ranking" },
    { body: { ranking: [] }, why: "an empty ranking" },
    { body: { ranking: ids(MAX_PLAYERS + 1) }, why: "more lineups than a room holds" },
    { body: { ranking: ["ana"] }, why: "an entry that isn't a player ID" },
    { body: { ranking: [id(1)], extra: true }, why: "an unknown field" },
  ])("rejects $why", ({ body }) => {
    expect(SubmitBallotRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe("UpdateVotingRequestSchema", () => {
  test("takes the audience, the window, both or neither", () => {
    for (const body of [
      {},
      { audience: "link" },
      { windowHours: 48 },
      { audience: "public", windowHours: 1 },
    ]) {
      expect(UpdateVotingRequestSchema.safeParse(body).success).toBe(true);
    }
  });

  test.each([
    { body: { audience: "everyone" }, field: "audience" },
    { body: { windowHours: 0 }, field: "windowHours" },
    { body: { windowHours: 169 }, field: "windowHours" },
    { body: { windowHours: 1.5 }, field: "windowHours" },
    { body: { closed: true }, field: "" },
  ])("rejects $body", ({ body, field }) => {
    const result = UpdateVotingRequestSchema.safeParse(body);
    expect(result.success).toBe(false);
    if (field) expect(result.error?.issues.map((issue) => issue.path)).toEqual([[field]]);
  });
});

describe("shortestWindowHours", () => {
  const ended = Date.parse("2026-11-19T12:00:00Z");
  test.each([
    { ms: 0, hours: 1 },
    { ms: 59 * 60_000, hours: 1 },
    // Exactly 1 hour in, a 1-hour window ends now, which has passed.
    { ms: HOUR_MS, hours: 2 },
    { ms: 25.5 * HOUR_MS, hours: 26 },
  ])("$ms ms after the draft: at least $hours", ({ ms, hours }) => {
    expect(shortestWindowHours(ended, ended + ms)).toBe(hours);
  });
});
