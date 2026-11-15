import { describe, expect, test } from "vitest";
import {
  apply,
  canBid,
  nextDeadline,
  startLot,
  type Action,
  type GameEvent,
  type GameState,
  type LineupEntry,
  type RejectionReason,
} from "./index.ts";

const T0 = 1_000_000;
const OPEN_MS = 15_000;
const BID_MS = 10_000;
const OPEN_DEADLINE = T0 + OPEN_MS;

const entry = (n: number): LineupEntry => ({ artistId: `old-${n}`, tier: 1, price: 1 });

/** Ana opens. Broke has $0 left; Full already has 5 artists. */
const initial: GameState = {
  settings: { openTimeoutMs: OPEN_MS, bidTimeoutMs: BID_MS, lineupSize: 5 },
  players: {
    ana: { budget: 30, lineup: [] },
    ben: { budget: 30, lineup: [] },
    cal: { budget: 15, lineup: [entry(1)] },
    broke: { budget: 0, lineup: [entry(1), entry(2)] },
    full: { budget: 30, lineup: [1, 2, 3, 4, 5].map(entry) },
  },
  lot: null,
};

const lotFor = (openerId: string) =>
  startLot(initial, { artistId: "artist-1", tier: 2, openerId }, T0);

const opening = lotFor("ana");

/** Applies actions in order, failing the test on any rejection. */
function run(state: GameState, steps: [Action, number][]) {
  const events: GameEvent[] = [];
  for (const [action, now] of steps) {
    const result = apply(state, action, now);
    if (!result.ok) throw new Error(`${action.type} at ${now} rejected: ${result.reason}`);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

const setOffer = (playerId: string, amount: number): Action => ({
  type: "setOffer",
  playerId,
  amount,
});
const open = (playerId: string, amount: number): Action => ({ type: "open", playerId, amount });
const bid = (playerId: string, amount: number): Action => ({ type: "bid", playerId, amount });
const tick: Action = { type: "tick" };

/** Ana opened at $5 at T0, so bidding closes at T0 + BID_MS. */
const bidding = run(opening, [[open("ana", 5), T0]]).state;
const BID_DEADLINE = T0 + BID_MS;

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

describe("purity", () => {
  const cases: [string, GameState, Action, number][] = [
    ["setOffer", opening, setOffer("ana", 3), T0],
    ["open", opening, open("ana", 3), T0],
    ["auto-open on tick", opening, tick, OPEN_DEADLINE],
    ["bid", bidding, bid("ben", 6), T0 + 1],
    ["award on tick", bidding, tick, BID_DEADLINE],
    ["rejected bid", bidding, bid("ana", 6), T0 + 1],
  ];

  test.each(cases)("%s: same input, same result, input untouched", (_, state, action, now) => {
    const frozen = deepFreeze(structuredCopy(state));
    const before = structuredCopy(frozen);
    const first = apply(frozen, action, now);
    const second = apply(frozen, action, now);
    expect(second).toEqual(first);
    expect(frozen).toEqual(before);
  });
});

function structuredCopy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

describe("startLot", () => {
  test("starts in opening with an empty offer and the open deadline", () => {
    expect(opening.lot).toEqual({
      artistId: "artist-1",
      tier: 2,
      openerId: "ana",
      phase: "opening",
      offerField: 0,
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
    const check = canBid(state, playerId, amount, now);
    const result = apply(state, bid(playerId, amount), now);
    if (expected === "ok") {
      expect(check).toEqual({ ok: true });
      expect(result.ok).toBe(true);
    } else {
      expect(check).toEqual({ ok: false, reason: expected });
      expect(result).toEqual({ ok: false, reason: expected });
    }
  });

  test("without now, canBid ignores deadlines", () => {
    expect(canBid(bidding, "ben", 6)).toEqual({ ok: true });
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
      expect(canBid(atZero, "broke", amount, T0 + 1).ok).toBe(false);
      expect(apply(atZero, bid("broke", amount), T0 + 1).ok).toBe(false);
    }
  });

  test("the README's first example: Ben wins for $22", () => {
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
