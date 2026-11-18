import { describe, expect, test } from "vitest";
import { SubmitBallotRequestSchema, UpdateVotingRequestSchema } from "./index.ts";

const id = (n: number) => `0190a8f2-3c4d-7e5f-8a9b-${String(n).padStart(12, "0")}`;

describe("SubmitBallotRequestSchema", () => {
  test("takes one to four player IDs", () => {
    expect(SubmitBallotRequestSchema.safeParse({ ranking: [id(1)] }).success).toBe(true);
    expect(SubmitBallotRequestSchema.safeParse({ ranking: [1, 2, 3, 4].map(id) }).success).toBe(
      true,
    );
  });

  test.each([
    { body: {}, why: "no ranking" },
    { body: { ranking: [] }, why: "an empty ranking" },
    { body: { ranking: [1, 2, 3, 4, 5].map(id) }, why: "more lineups than a room holds" },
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
