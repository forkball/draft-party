import { canBid, REJECTION_REASONS } from "@draft/game";
import { describe, expect, test } from "vitest";
import { BID_CASES } from "./bid-cases.ts";
import { ANA, BEN, complete, holding, opening, viewOf } from "./fixtures.ts";
import { bidCheck, lineupOf } from "./view.ts";

describe("bidCheck", () => {
  test.each(BID_CASES)(
    "gives $expected, as canBid does on the full state",
    ({ expected, build, viewer, amount }) => {
      const { state, now } = build();
      expect(canBid(state, viewer, amount, now)).toBe(expected);
      expect(bidCheck(viewOf(state, viewer), viewer, amount, now)).toBe(expected);
    },
  );

  test("the table covers every reason canBid can give", () => {
    const covered = new Set(BID_CASES.map((c) => c.expected));
    const reasons = REJECTION_REASONS.filter((reason) => reason !== "not_opener");
    expect([...covered].sort()).toEqual(["ok", ...reasons].sort());
  });

  test("a lot past its deadline is closed until the server settles it", () => {
    const { state } = holding();
    const view = viewOf(state, BEN);
    expect(bidCheck(view, BEN, 4, state.lot!.deadline - 1)).toBe("ok");
    expect(bidCheck(view, BEN, 4, state.lot!.deadline)).toBe("lot_closed");
  });

  test("an opening lot past its deadline doesn't guess the hidden offer", () => {
    const { state } = opening();
    expect(bidCheck(viewOf(state, BEN), BEN, 1, state.lot!.deadline + 1)).toBe("lot_closed");
  });
});

test("lineupOf bills by tier, then price", () => {
  const { state } = complete();
  const lineup = lineupOf(viewOf(state, ANA), ANA);
  expect(lineup).toHaveLength(5);
  expect(lineup.map((entry) => entry.tier)).toEqual([...lineup.map((e) => e.tier)].sort());
});
