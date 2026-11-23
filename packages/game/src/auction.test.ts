import { describe, expect, test } from "vitest";
// The single-lot auction on its own. `draft.test.ts` covers whole drafts.
import { apply, canBid, nextDeadline, passRejection, startLot, type LotAction } from "./auction.ts";
import {
  LINEUP_SIZE,
  LOT_BREAK_MS,
  type GameEvent,
  type GameState,
  type LineupEntry,
  type RejectionReason,
} from "./index.ts";
import {
  BID_MS,
  bid,
  deepFreeze,
  fold,
  jsonCopy,
  OPEN_MS,
  open,
  pass,
  setOffer,
  T0,
  tick,
} from "./testing.ts";

const OPEN_DEADLINE = T0 + OPEN_MS;

const entry = (n: number): LineupEntry => ({ artistId: `old-${n}`, tier: 1, price: 1 });

/** Ana opens. Broke has $0 left; Full already has 5 artists. */
const initial: GameState = {
  settings: { openTimeoutMs: OPEN_MS, bidTimeoutMs: BID_MS, lotBreakMs: LOT_BREAK_MS },
  players: {
    ana: { budget: 30, lineup: [] },
    ben: { budget: 30, lineup: [] },
    cal: { budget: 15, lineup: [entry(1)] },
    broke: { budget: 0, lineup: [entry(1), entry(2)] },
    full: { budget: 30, lineup: Array.from({ length: LINEUP_SIZE }, (_, i) => entry(i)) },
  },
  lot: null,
};

const lotFor = (openerId: string) =>
  startLot(initial, { artistId: "artist-1", tier: 2, openerId }, T0);

const opening = lotFor("ana");

/** Applies actions in order, failing the test on any rejection. */
function run(state: GameState, steps: [LotAction, number][]) {
  const events: GameEvent[] = [];
  for (const [action, now] of steps) {
    const result = apply(state, action, now);
    if (!result.ok) throw new Error(`${action.type} at ${now} rejected: ${result.reason}`);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

/** Ana opened at $5 at T0, so bidding closes at T0 + BID_MS. */
const bidding = run(opening, [[open("ana", 5), T0]]).state;
const BID_DEADLINE = T0 + BID_MS;

describe("purity", () => {
  const cases: [string, GameState, LotAction, number][] = [
    ["setOffer", opening, setOffer("ana", 3), T0],
    ["open", opening, open("ana", 3), T0],
    ["auto-open on tick", opening, tick, OPEN_DEADLINE],
    ["bid", bidding, bid("ben", 6), T0 + 1],
    ["award on tick", bidding, tick, BID_DEADLINE],
    ["rejected bid", bidding, bid("ana", 6), T0 + 1],
    ["pass", bidding, pass("ben"), T0 + 1],
    ["fold", bidding, fold("ben"), T0 + 1],
  ];

  test.each(cases)("%s: same input, same result, input untouched", (_, state, action, now) => {
    const frozen = deepFreeze(jsonCopy(state));
    const before = jsonCopy(frozen);
    const first = apply(frozen, action, now);
    const second = apply(frozen, action, now);
    expect(second).toEqual(first);
    expect(frozen).toEqual(before);
  });
});

describe("startLot", () => {
  test("starts in opening with an empty offer and the open deadline", () => {
    expect(opening.lot).toEqual({
      artistId: "artist-1",
      tier: 2,
      openerId: "ana",
      phase: "opening",
      offerField: 0,
      passed: [],
      folded: [],
      skipped: [],
      deadline: OPEN_DEADLINE,
    });
  });
});

describe("opening", () => {
  test("a valid offer moves to bidding with the bid deadline", () => {
    const { state, events } = run(opening, [[open("ana", 5), T0 + 2_000]]);
    expect(state.lot).toMatchObject({
      phase: "bidding",
      highBid: { playerId: "ana", amount: 5 },
      deadline: T0 + 2_000 + BID_MS,
    });
    expect(events).toEqual([
      { type: "opened", playerId: "ana", amount: 5, deadline: T0 + 2_000 + BID_MS },
    ]);
  });

  test("the opener can open with their whole budget, or $0", () => {
    expect(apply(opening, open("ana", 30), T0).ok).toBe(true);
    expect(apply(opening, open("ana", 0), T0).ok).toBe(true);
  });

  test("setOffer updates the offer field without starting the countdown", () => {
    const { state, events } = run(opening, [[setOffer("ana", 7), T0 + 1_000]]);
    expect(state.lot).toMatchObject({ phase: "opening", offerField: 7, deadline: OPEN_DEADLINE });
    expect(events).toEqual([{ type: "offerChanged", playerId: "ana", amount: 7 }]);
  });

  const rejections: [string, GameState, string, number, RejectionReason][] = [
    ["a non-opener", opening, "ben", 5, "not_opener"],
    ["an amount over budget", opening, "ana", 31, "over_budget"],
    ["a negative amount", opening, "ana", -1, "too_low"],
    ["a fractional amount", opening, "ana", 1.5, "invalid_amount"],
    ["NaN", opening, "ana", NaN, "invalid_amount"],
    ["an unknown player", opening, "zed", 5, "unknown_player"],
    ["a prototype key as player", opening, "constructor", 5, "unknown_player"],
    ["after the lot opened", bidding, "ana", 6, "wrong_phase"],
    [
      "after the lot was awarded",
      run(bidding, [[tick, BID_DEADLINE]]).state,
      "ana",
      1,
      "lot_closed",
    ],
  ];

  describe.each(["setOffer", "open"] as const)("%s rejects", (type) => {
    test.each(rejections)("%s", (_, state, playerId, amount, reason) => {
      expect(apply(state, { type, playerId, amount }, T0 + 1)).toEqual({ ok: false, reason });
    });
  });
});

describe("open timeout", () => {
  test("a tick before the open deadline changes nothing", () => {
    const result = apply(opening, tick, OPEN_DEADLINE - 1);
    expect(result).toEqual({ ok: true, state: opening, events: [] });
  });

  test("at the deadline, the last setOffer value is submitted", () => {
    const { state, events } = run(opening, [
      [setOffer("ana", 3), T0 + 1_000],
      [setOffer("ana", 7), T0 + 2_000],
      [tick, OPEN_DEADLINE],
    ]);
    expect(state.lot).toMatchObject({
      phase: "bidding",
      highBid: { playerId: "ana", amount: 7 },
      deadline: OPEN_DEADLINE + BID_MS,
    });
    expect(events.at(-1)).toEqual({
      type: "opened",
      playerId: "ana",
      amount: 7,
      deadline: OPEN_DEADLINE + BID_MS,
    });
  });

  test("with no setOffer, $0 is submitted", () => {
    const { state } = run(opening, [[tick, OPEN_DEADLINE]]);
    expect(state.lot?.highBid).toEqual({ playerId: "ana", amount: 0 });
  });

  test("a late tick counts the bid deadline from the open deadline, not from now", () => {
    const { state } = run(opening, [[tick, OPEN_DEADLINE + 4_000]]);
    expect(nextDeadline(state)).toBe(OPEN_DEADLINE + BID_MS);
  });

  test("a tick past both deadlines opens and awards the lot in one go", () => {
    const { state, events } = run(opening, [[tick, OPEN_DEADLINE + BID_MS]]);
    expect(events.map((e) => e.type)).toEqual(["opened", "lotWon"]);
    expect(state.lot).toBeNull();
    expect(state.players.ana?.lineup).toEqual([{ artistId: "artist-1", tier: 2, price: 0 }]);
  });

  test("an open after the deadline is too late, but a bid then is accepted", () => {
    expect(apply(opening, open("ana", 5), OPEN_DEADLINE)).toEqual({
      ok: false,
      reason: "wrong_phase",
    });
    const { events } = run(opening, [[bid("ben", 1), OPEN_DEADLINE + 1]]);
    expect(events.map((e) => e.type)).toEqual(["opened", "bidAccepted"]);
  });
});

describe("bids: canBid and apply agree", () => {
  const afterBen = run(bidding, [[bid("ben", 6), T0 + 1_000]]).state;

  // [name, state, playerId, amount, now, expected]
  const cases: [string, GameState, string, number, number, RejectionReason | "ok"][] = [
    ["one dollar over the high bid", bidding, "ben", 6, T0 + 1, "ok"],
    ["the bidder's whole budget", bidding, "ben", 30, T0 + 1, "ok"],
    ["just before the deadline", bidding, "ben", 6, BID_DEADLINE - 1, "ok"],
    ["equal to the high bid", bidding, "ben", 5, T0 + 1, "too_low"],
    ["below the high bid", bidding, "ben", 2, T0 + 1, "too_low"],
    ["an equal bid that arrives second", afterBen, "cal", 6, T0 + 2_000, "too_low"],
    ["over the bidder's budget", bidding, "cal", 16, T0 + 1, "over_budget"],
    ["the opener against their own offer", bidding, "ana", 6, T0 + 1, "already_high_bidder"],
    ["the high bidder raising themselves", afterBen, "ben", 7, T0 + 2_000, "already_high_bidder"],
    ["the opener once outbid", afterBen, "ana", 7, T0 + 2_000, "ok"],
    ["a player with a full lineup", bidding, "full", 6, T0 + 1, "lineup_full"],
    ["a broke player", bidding, "broke", 6, T0 + 1, "over_budget"],
    ["during opening", opening, "ben", 1, T0 + 1, "wrong_phase"],
    ["at the bid deadline", bidding, "ben", 6, BID_DEADLINE, "lot_closed"],
    ["after the deadline, before any tick", bidding, "ben", 6, BID_DEADLINE + 5_000, "lot_closed"],
    [
      "after the lot was awarded",
      run(bidding, [[tick, BID_DEADLINE]]).state,
      "ben",
      6,
      BID_DEADLINE,
      "lot_closed",
    ],
    ["an unknown player", bidding, "zed", 6, T0 + 1, "unknown_player"],
    ["a fractional amount", bidding, "ben", 6.5, T0 + 1, "invalid_amount"],
    ["an infinite amount", bidding, "ben", Infinity, T0 + 1, "invalid_amount"],
  ];

  test.each(cases)("%s", (_, state, playerId, amount, now, expected) => {
    const result = apply(state, bid(playerId, amount), now);
    expect(canBid(state, playerId, amount, now)).toBe(expected);
    expect(result.ok ? "ok" : result.reason).toBe(expected);
  });
});

describe("bid deadline", () => {
  test("each accepted bid resets the deadline", () => {
    const { state, events } = run(bidding, [
      [bid("ben", 6), T0 + 9_000],
      [bid("cal", 7), T0 + 18_000],
    ]);
    expect(nextDeadline(state)).toBe(T0 + 28_000);
    expect(events).toEqual([
      { type: "bidAccepted", playerId: "ben", amount: 6, deadline: T0 + 19_000 },
      { type: "bidAccepted", playerId: "cal", amount: 7, deadline: T0 + 28_000 },
    ]);
  });

  const afterBen = run(bidding, [[bid("ben", 6), T0 + 9_000]]).state;

  test("a tick before the deadline changes nothing", () => {
    // Past the original deadline, but the bid reset it.
    expect(apply(afterBen, tick, T0 + 19_000 - 1)).toEqual({
      ok: true,
      state: afterBen,
      events: [],
    });
  });

  test.each([0, 1, 60_000])("a tick %ims after the deadline awards the lot", (late) => {
    const { state, events } = run(afterBen, [[tick, T0 + 19_000 + late]]);
    expect(events).toEqual([{ type: "lotWon", playerId: "ben", artistId: "artist-1", price: 6 }]);
    expect(state.lot).toBeNull();
    expect(state.players.ben).toEqual({
      budget: 24,
      lineup: [{ artistId: "artist-1", tier: 2, price: 6 }],
    });
    expect(state.players.ana).toEqual(initial.players.ana);
  });

  test("a tick after the lot was awarded does nothing", () => {
    const { state } = run(afterBen, [[tick, T0 + 19_000]]);
    expect(apply(state, tick, T0 + 99_000)).toEqual({ ok: true, state, events: [] });
  });
});

describe("outcomes", () => {
  test("nobody bids: the opener wins at the opening price", () => {
    const { state, events } = run(bidding, [[tick, BID_DEADLINE]]);
    expect(events).toEqual([{ type: "lotWon", playerId: "ana", artistId: "artist-1", price: 5 }]);
    expect(state.players.ana).toEqual({
      budget: 25,
      lineup: [{ artistId: "artist-1", tier: 2, price: 5 }],
    });
  });

  test("a broke player can open at $0 and wins if nobody bids", () => {
    const lot = lotFor("broke");
    expect(apply(lot, open("broke", 1), T0)).toEqual({ ok: false, reason: "over_budget" });
    const { state } = run(lot, [
      [open("broke", 0), T0],
      [tick, T0 + BID_MS],
    ]);
    expect(state.players.broke).toEqual({
      budget: 0,
      lineup: [entry(1), entry(2), { artistId: "artist-1", tier: 2, price: 0 }],
    });
  });

  test("every bid a broke player tries is rejected", () => {
    const atZero = run(lotFor("ben"), [[open("ben", 0), T0]]).state;
    for (const amount of [0, 1, 2, 30]) {
      expect(canBid(atZero, "broke", amount, T0 + 1)).not.toBe("ok");
      expect(apply(atZero, bid("broke", amount), T0 + 1).ok).toBe(false);
    }
  });

  test("docs/game.md's first example: Ben wins for $22", () => {
    const { state } = run(opening, [
      [open("ana", 5), T0],
      [bid("cal", 10), T0 + 3_000],
      [bid("ben", 22), T0 + 6_000],
      [tick, T0 + 16_000],
    ]);
    expect(state.players.ben?.budget).toBe(8);
    expect(state.players.ben?.lineup).toEqual([{ artistId: "artist-1", tier: 2, price: 22 }]);
    expect(state.players.ana).toEqual(initial.players.ana);
    expect(state.players.cal).toEqual(initial.players.cal);
  });
});

describe("nextDeadline", () => {
  test("follows the open deadline, then the bid deadline, then nothing", () => {
    expect(nextDeadline(opening)).toBe(OPEN_DEADLINE);
    expect(nextDeadline(bidding)).toBe(BID_DEADLINE);
    expect(nextDeadline(run(bidding, [[tick, BID_DEADLINE]]).state)).toBeUndefined();
  });
});

// In `bidding`, Ana holds $5. Ben ($30) and Cal ($15) can outbid her; Broke ($0)
// can't afford to, and Full has no room.
describe("passing and folding", () => {
  test("a pass keeps the lot going while someone else can still outbid", () => {
    const { state, events } = run(bidding, [[pass("ben"), T0 + 1]]);
    expect(events).toEqual([{ type: "passed", playerId: "ben" }]);
    expect(state.lot).toMatchObject({ passed: ["ben"], folded: [], deadline: BID_DEADLINE });
  });

  test("once everyone who could outbid has passed, the high bidder wins at once", () => {
    const { state, events } = run(bidding, [
      [pass("ben"), T0 + 1],
      [pass("cal"), T0 + 2],
    ]);
    expect(events).toEqual([
      { type: "passed", playerId: "ben" },
      { type: "passed", playerId: "cal" },
      { type: "lotWon", playerId: "ana", artistId: "artist-1", price: 5 },
    ]);
    expect(state.lot).toBeNull();
    expect(state.players.ana!.budget).toBe(25);
  });

  test("with two players, a pass ends the lot", () => {
    const two: GameState = {
      ...initial,
      players: { ana: initial.players.ana!, ben: initial.players.ben! },
    };
    const lot = run(startLot(two, { artistId: "artist-1", tier: 2, openerId: "ana" }, T0), [
      [open("ana", 5), T0],
    ]).state;
    const { state, events } = run(lot, [[pass("ben"), T0 + 1]]);
    expect(events.at(-1)).toEqual({
      type: "lotWon",
      playerId: "ana",
      artistId: "artist-1",
      price: 5,
    });
    expect(state.lot).toBeNull();
  });

  test("a new bid clears passes: the passer can bid or pass again", () => {
    const afterCal = run(bidding, [
      [pass("ben"), T0 + 1],
      [bid("cal", 6), T0 + 2],
    ]).state;
    expect(afterCal.lot!.passed).toEqual([]);
    expect(canBid(afterCal, "ben", 7, T0 + 3)).toBe("ok");
    // Ana was outbid, so now she and Ben both have to pass for Cal to win early.
    const { state } = run(afterCal, [
      [pass("ben"), T0 + 3],
      [pass("ana"), T0 + 4],
    ]);
    expect(state.lot).toBeNull();
    expect(state.players.cal!.budget).toBe(9);
  });

  test("a passer can't bid until someone else does", () => {
    const passed = run(bidding, [[pass("ben"), T0 + 1]]).state;
    expect(apply(passed, bid("ben", 6), T0 + 2)).toEqual({ ok: false, reason: "passed" });
    expect(canBid(passed, "ben", 6, T0 + 2)).toBe("passed");
  });

  test("a fold lasts the whole lot, even after a new bid", () => {
    const { state, events } = run(bidding, [
      [fold("ben"), T0 + 1],
      [bid("cal", 6), T0 + 2],
    ]);
    expect(events[0]).toEqual({ type: "folded", playerId: "ben" });
    expect(state.lot).toMatchObject({ passed: [], folded: ["ben"] });
    expect(apply(state, bid("ben", 7), T0 + 3)).toEqual({ ok: false, reason: "folded" });
    // Ana is the only one left who can outbid Cal: her pass ends the lot.
    expect(run(state, [[pass("ana"), T0 + 3]]).state.players.cal!.budget).toBe(9);
  });

  test("a player who passed can still fold", () => {
    const { state } = run(bidding, [
      [pass("ben"), T0 + 1],
      [fold("ben"), T0 + 2],
    ]);
    expect(state.lot).toMatchObject({ passed: ["ben"], folded: ["ben"] });
  });

  const cases: [string, GameState, string, "pass" | "fold", RejectionReason][] = [
    ["during opening", opening, "ben", "pass", "wrong_phase"],
    ["by the high bidder", bidding, "ana", "pass", "already_high_bidder"],
    ["with a full lineup", bidding, "full", "fold", "lineup_full"],
    ["by someone not playing", bidding, "nobody", "pass", "unknown_player"],
    ["twice", run(bidding, [[pass("ben"), T0 + 1]]).state, "ben", "pass", "passed"],
    ["after folding", run(bidding, [[fold("ben"), T0 + 1]]).state, "ben", "pass", "folded"],
    ["after the lot", run(bidding, [[tick, BID_DEADLINE]]).state, "ben", "fold", "lot_closed"],
  ];

  test.each(cases)("is rejected %s", (_, state, playerId, type, reason) => {
    const action = type === "pass" ? pass(playerId) : fold(playerId);
    expect(apply(state, action, T0 + 2)).toEqual({ ok: false, reason });
    expect(passRejection(state, playerId, type)).toBe(reason);
  });

  test("a pass after the bid deadline is too late: the lot was already awarded", () => {
    expect(apply(bidding, pass("ben"), BID_DEADLINE)).toEqual({ ok: false, reason: "lot_closed" });
  });
});
