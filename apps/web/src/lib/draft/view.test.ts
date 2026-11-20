import { canBid, REJECTION_REASONS } from "@draft/game";
import { describe, expect, test } from "vitest";
import { BID_CASES } from "./bid-cases.ts";
import { act, ANA, BEN, CAL, complete, holding, opening, skipped, viewOf } from "./fixtures.ts";
import { bidCheck, lineupOf, skipCheck } from "./view.ts";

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
    const reasons = REJECTION_REASONS.filter(
      (reason) => !["not_opener", "last_artist", "skip_limit"].includes(reason),
    );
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

describe("skipCheck", () => {
  test("only the opener can skip, before opening", () => {
    const { state, now } = opening();
    expect(skipCheck(viewOf(state, ANA), ANA, now)).toBe("ok");
    expect(skipCheck(viewOf(state, BEN), BEN, now)).toBe("not_opener");
    const { state: held, now: later } = holding();
    expect(skipCheck(viewOf(held, ANA), ANA, later)).toBe("wrong_phase");
  });

  test("the last opener can't skip once no other artist is left", () => {
    const moment = skipped();
    const { state, now } = act(moment, { type: "skip", playerId: BEN }, moment.now + 1000);
    const view = viewOf(state, CAL);
    expect(skipCheck(view, CAL, now)).toBe("ok");
    const noneLeft = { ...view, artistsLeftByTier: view.artistsLeftByTier.map(() => 0) };
    expect(skipCheck(noneLeft, CAL, now)).toBe("last_artist");
  });

  test("the last opener can't skip after two artists in a row were dropped", () => {
    const moment = skipped();
    const { state, now } = act(moment, { type: "skip", playerId: BEN }, moment.now + 1000);
    const view = viewOf({ ...state, discardsInARow: 2 }, CAL);
    expect(skipCheck(view, CAL, now)).toBe("skip_limit");
  });
});
