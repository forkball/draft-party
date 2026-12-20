import { canBid, REJECTION_REASONS } from "@draft/game";
import { describe, expect, test } from "vitest";
import { BID_CASES } from "../fixtures/bid-cases.ts";
import {
  act,
  alone,
  ANA,
  BEN,
  CAL,
  complete,
  holding,
  lastOpener,
  opening,
  skipped,
  viewOf,
} from "../fixtures/draft.ts";
import { bidCheck, claimOnly, lineupOf, outOfLot, skipCheck } from "./view.ts";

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
      (reason) => !["not_opener", "last_artist", "no_skips_left"].includes(reason),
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

  test("a player with no skips left can't skip", () => {
    const { state, now } = opening();
    const players = { ...state.players, [ANA]: { ...state.players[ANA]!, skipsLeft: 0 } };
    expect(skipCheck(viewOf({ ...state, players }, ANA), ANA, now)).toBe("no_skips_left");
  });
});

describe("claimOnly", () => {
  test("an opener with others still to open or bid has an offer to make", () => {
    expect(claimOnly(viewOf(opening().state, ANA), ANA)).toBeNull();
    expect(claimOnly(viewOf(skipped().state, BEN), BEN)).toBeNull();
  });

  test("the last opener after everyone else skipped can only claim", () => {
    expect(claimOnly(viewOf(lastOpener().state, CAL), CAL)).toBe("skipped");
  });

  test("an opener nobody else could outbid can only claim", () => {
    expect(claimOnly(viewOf(alone().state, ANA), ANA)).toBe("alone");
  });
});

describe("outOfLot", () => {
  test("nobody is out before anyone has bid, and the high bidder never is", () => {
    const view = viewOf(holding().state, ANA);
    expect(outOfLot(view, ANA)).toBeUndefined();
    expect(outOfLot(view, BEN)).toBeUndefined();
  });

  test("a player who skipped is out, and an unknown one isn't", () => {
    const view = viewOf(skipped().state, BEN);
    expect(view.order.map((id) => outOfLot(view, id))).toContain("Skipped");
    expect(outOfLot(view, "nobody")).toBeUndefined();
  });

  test("a full lineup is out of every lot", () => {
    const { state } = complete();
    const view = viewOf(state, ANA);
    expect(view.order.some((id) => outOfLot(view, id) === "Full")).toBe(true);
  });
});
