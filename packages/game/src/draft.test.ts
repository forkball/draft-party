import { describe, expect, test } from "vitest";
import {
  apply,
  canBid,
  canPass,
  canSkip,
  isComplete,
  LINEUP_SIZE,
  compareBilling,
  lineupFor,
  minOpening,
  LOT_BREAK_MS,
  MAX_PLAYERS,
  nextDeadline,
  openerAfterSkip,
  splitTiers,
  startDraft,
  TIER_COUNT,
  type Action,
  type DraftOptions,
  type DraftState,
  type GameEvent,
  type PoolArtist,
  type StartRejectionReason,
  type TierOrder,
} from "./index.ts";
import {
  BID_MS,
  bid,
  deepFreeze,
  jsonCopy,
  OPEN_MS,
  open,
  pass,
  skip,
  T0,
  tick,
} from "./testing.ts";

const ana = { id: "ana", name: "Ana" };
const ben = { id: "ben", name: "Ben" };
const cal = { id: "cal", name: "Cal" };
const dee = { id: "dee", name: "Dee" };

/** `n` artists with distinct popularity, `a000` the most popular. */
function makePool(n: number): PoolArtist[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `a${String(i).padStart(3, "0")}`,
    name: `Artist ${i}`,
    popularity: n - i,
  }));
}

const defaults: DraftOptions = { players: [ana, ben, cal], pool: makePool(30), seed: 1, now: T0 };

function start(options: Partial<DraftOptions> = {}) {
  const result = startDraft({ ...defaults, ...options });
  if (!result.ok) throw new Error(`startDraft rejected: ${result.reason}`);
  return result;
}

function must(state: DraftState, action: Action, now: number) {
  const result = apply(state, action, now);
  if (!result.ok) throw new Error(`${action.type} at ${now} rejected: ${result.reason}`);
  return result;
}

/** Ticks at each deadline until the draft ends: every opener times out at the minimum. */
function tickToEnd(state: DraftState) {
  const events: GameEvent[] = [];
  for (let at = nextDeadline(state); at !== undefined; at = nextDeadline(state)) {
    const result = must(state, tick, at);
    state = result.state;
    events.push(...result.events);
  }
  return { state, events };
}

/**
 * Plays the current lot: `script` gets the opener and returns the actions, which
 * arrive a second apart. Then ticks at the bid deadline, and at the end of the
 * break so the next lot starts.
 */
function playLot(state: DraftState, script: (openerId: string) => Action[]) {
  const events: GameEvent[] = [];
  const step = (action: Action, at: number) => {
    const result = must(state, action, at);
    state = result.state;
    events.push(...result.events);
  };
  let at = state.lot!.deadline - OPEN_MS;
  for (const action of script(state.lot!.openerId)) step(action, (at += 1_000));
  step(tick, nextDeadline(state)!);
  if (state.nextLotAt !== null) step(tick, state.nextLotAt);
  return { state, events };
}

const started = (events: GameEvent[]) =>
  events.flatMap((e) => (e.type === "lotStarted" ? [e] : []));
const won = (events: GameEvent[]) => events.flatMap((e) => (e.type === "lotWon" ? [e] : []));

describe("startDraft", () => {
  test("puts the first lot up in opening, from the openers' tier, for the first player in the order", () => {
    const { state, events } = start({ order: ["cal", "ana", "ben"] });
    expect(state.phase).toBe("drafting");
    expect(state.order).toEqual(["cal", "ana", "ben"]);
    expect(state.lot).toMatchObject({
      tier: TIER_COUNT,
      openerId: "cal",
      phase: "opening",
      deadline: T0 + OPEN_MS,
    });
    expect(state.pool.at(-1)).not.toContain(state.lot!.artistId);
    expect(events).toEqual([
      {
        type: "lotStarted",
        artistId: state.lot!.artistId,
        tier: TIER_COUNT,
        openerId: "cal",
        deadline: T0 + OPEN_MS,
      },
    ]);
    expect(nextDeadline(state)).toBe(T0 + OPEN_MS);
  });

  test("gives everyone the default budget and an empty lineup", () => {
    const { state } = start();
    expect(state.players.ana).toEqual({
      name: "Ana",
      budget: 30,
      lineup: [],
      skipsLeft: 3,
    });
    expect(state.settings).toEqual({
      openTimeoutMs: OPEN_MS,
      bidTimeoutMs: BID_MS,
      lotBreakMs: LOT_BREAK_MS,
      tierOrder: "bottomUp",
    });
  });

  test("uses the settings it's given", () => {
    const { state } = start({
      settings: {
        budget: 500,
        openTimeoutMs: 5_000,
        bidTimeoutMs: 60_000,
        skipsPerPlayer: 0,
        lotBreakMs: 0,
        tierOrder: "topDown",
      },
    });
    expect(state.players.ben?.budget).toBe(500);
    expect(state.players.ben?.skipsLeft).toBe(0);
    expect(state.settings).toEqual({
      openTimeoutMs: 5_000,
      bidTimeoutMs: 60_000,
      lotBreakMs: 0,
      tierOrder: "topDown",
    });
    expect(state.lot?.tier).toBe(1);
    expect(state.lot?.deadline).toBe(T0 + 5_000);
  });

  test("the state is plain JSON", () => {
    const { state } = start();
    expect(jsonCopy(state)).toEqual(state);
  });

  const rejections: [string, Partial<DraftOptions>, StartRejectionReason][] = [
    ["one player", { players: [ana] }, "invalid_players"],
    [
      "more players than a room holds",
      {
        players: Array.from({ length: MAX_PLAYERS + 1 }, (_, i) => ({
          id: `p${i}`,
          name: `P${i}`,
        })),
      },
      "invalid_players",
    ],
    [
      "a duplicate player ID",
      { players: [ana, ben, { id: "ana", name: "Ana 2" }] },
      "invalid_players",
    ],
    ["an order missing a player", { order: ["ana", "ben"] }, "invalid_order"],
    ["an order with an extra player", { order: ["ana", "ben", "cal", "dee"] }, "invalid_order"],
    ["an order with a duplicate", { order: ["ana", "ana", "ben"] }, "invalid_order"],
    ["an order with an unknown player", { order: ["ana", "ben", "zed"] }, "invalid_order"],
    ["a budget below the minimum", { settings: { budget: 4 } }, "invalid_settings"],
    ["a budget above the maximum", { settings: { budget: 501 } }, "invalid_settings"],
    ["a fractional budget", { settings: { budget: 10.5 } }, "invalid_settings"],
    ["an open timeout too short", { settings: { openTimeoutMs: 4_999 } }, "invalid_settings"],
    ["an open timeout too long", { settings: { openTimeoutMs: 60_001 } }, "invalid_settings"],
    ["a NaN bid timeout", { settings: { bidTimeoutMs: NaN } }, "invalid_settings"],
    ["too many skips", { settings: { skipsPerPlayer: 11 } }, "invalid_settings"],
    ["a negative skip count", { settings: { skipsPerPlayer: -1 } }, "invalid_settings"],
    ["a negative lot break", { settings: { lotBreakMs: -1 } }, "invalid_settings"],
    ["a lot break too long", { settings: { lotBreakMs: 60_001 } }, "invalid_settings"],
    [
      "an unknown tier order",
      { settings: { tierOrder: "sideways" as TierOrder } },
      "invalid_settings",
    ],
    [
      "a duplicate artist ID",
      { pool: [...makePool(30), { id: "a000", name: "Again", popularity: 1 }] },
      "invalid_pool",
    ],
    [
      "a NaN popularity",
      { pool: [...makePool(30), { id: "zz", name: "Odd", popularity: NaN }] },
      "invalid_pool",
    ],
  ];

  test.each(rejections)("rejects %s", (_, options, reason) => {
    expect(startDraft({ ...defaults, ...options })).toEqual({
      ok: false,
      reason,
    });
  });

  test("accepts the settings limits", () => {
    for (const budget of [5, 500])
      expect(start({ settings: { budget } }).state.players.ana?.budget).toBe(budget);
    start({ settings: { openTimeoutMs: 5_000, bidTimeoutMs: 60_000 } });
  });
});

describe("pool depth", () => {
  test.each([
    [2, 20],
    [3, 30],
    [4, 40],
  ])("%i players: %i artists (2 × players per tier) pass, one fewer fails", (count, size) => {
    const players = [ana, ben, cal, dee].slice(0, count);
    const options = { players, seed: 1, now: T0 };
    expect(startDraft({ ...options, pool: makePool(size) }).ok).toBe(true);
    expect(startDraft({ ...options, pool: makePool(size - 1) })).toEqual({
      ok: false,
      reason: "pool_too_small",
    });
  });
});

describe("tiers", () => {
  test("60 artists give 5 tiers of 12, most popular first", () => {
    const pool = makePool(60);
    const tiers = splitTiers([...pool].reverse());
    expect(tiers.map((t) => t.length)).toEqual([12, 12, 12, 12, 12]);
    expect(tiers.flat()).toEqual(pool.map((a) => a.id));
  });

  test("ties are broken by ID", () => {
    const pool = ["d", "b", "e", "a", "c"].map((id) => ({ id, name: id, popularity: 50 }));
    expect(splitTiers([{ id: "z", name: "z", popularity: 99 }, ...pool]).flat()).toEqual([
      "z",
      "a",
      "b",
      "c",
      "d",
      "e",
    ]);
  });

  test("uneven totals differ by at most 1 per tier, the extras in the top tiers", () => {
    expect(splitTiers(makePool(62)).map((t) => t.length)).toEqual([13, 13, 12, 12, 12]);
    for (let n = 40; n <= 70; n++) {
      const sizes = splitTiers(makePool(n)).map((t) => t.length);
      expect(sizes.reduce((a, b) => a + b)).toBe(n);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    }
  });

  test("startDraft keeps the split, minus the first lot's artist", () => {
    const pool = makePool(30);
    const { state } = start({ pool });
    expect([...state.pool.at(-1)!, state.lot!.artistId].sort()).toEqual(splitTiers(pool).at(-1));
    expect(state.pool.slice(0, -1)).toEqual(splitTiers(pool).slice(0, -1));
  });
});

describe("the docs/game.md example", () => {
  // [opener, actions, then each player's money · artists won]
  const lots: [string, Action[], Record<string, [number, number]>][] = [
    [
      "ana",
      [open("ana", 5), bid("cal", 10), bid("ben", 22)],
      { ana: [30, 0], ben: [8, 1], cal: [30, 0] },
    ],
    ["ben", [open("ben", 1), bid("cal", 15)], { ana: [30, 0], ben: [8, 1], cal: [15, 1] }],
    // Ana alone has no opener, so she opens the rest of the round.
    ["ana", [open("ana", 2), bid("ben", 8)], { ana: [30, 0], ben: [0, 2], cal: [15, 1] }],
    [
      "ana",
      [open("ana", 1), bid("cal", 10), bid("ana", 11)],
      { ana: [19, 1], ben: [0, 2], cal: [15, 1] },
    ],
    ["ben", [open("ben", 0)], { ana: [19, 1], ben: [0, 3], cal: [15, 1] }],
  ];

  test("budgets and lineup counts match the table after each lot", () => {
    let { state } = start({ order: ["ana", "ben", "cal"], seed: 42 });
    const tiers: number[] = [];
    for (const [opener, actions, after] of lots) {
      expect(state.lot?.openerId).toBe(opener);
      tiers.push(state.lot!.tier);
      state = playLot(state, () => actions).state;
      const table = Object.fromEntries(
        Object.entries(state.players).map(([id, p]) => [id, [p.budget, p.lineup.length]]),
      );
      expect(table).toEqual(after);
    }
    // Lot 5 starts the next round: everyone has an opener.
    expect(tiers).toEqual([5, 5, 5, 5, 4]);
    expect(state.lot?.openerId).toBe("cal");
  });
});

describe("a draft driven by ticks only", () => {
  const { state: first, events: startEvents } = start({
    players: [ana, ben, cal, dee],
    pool: makePool(40),
  });
  const { state, events } = tickToEnd(first);
  const all = [...startEvents, ...events];

  test("completes after 20 lots, with full lineups, each opener paying the minimum", () => {
    expect(won(all)).toHaveLength(20);
    // Every lot opens at $1, but the last: nobody else has room, so it's free.
    const last = first.order.at(-1)!;
    for (const [id, player] of Object.entries(state.players)) {
      expect(player.lineup).toHaveLength(LINEUP_SIZE);
      expect(player.budget).toBe(id === last ? 26 : 25);
    }
    expect(all.at(-1)).toEqual({ type: "draftCompleted" });
    expect(all.filter((e) => e.type === "draftCompleted")).toHaveLength(1);
    expect(isComplete(state)).toBe(true);
    expect(state.phase).toBe("complete");
    expect(nextDeadline(state)).toBeUndefined();
  });

  test("each lot starts the break after the last one was won", () => {
    // A lot takes OPEN_MS to time out and BID_MS to award, then the break.
    const lot = OPEN_MS + BID_MS + LOT_BREAK_MS;
    expect(started(all).map((e) => e.deadline)).toEqual(
      Array.from({ length: 20 }, (_, i) => T0 + i * lot + OPEN_MS),
    );
  });

  test("every player opens once per tier, in draft order", () => {
    expect(started(all).map((e) => e.openerId)).toEqual(Array(5).fill(first.order).flat());
    expect(started(all).map((e) => e.tier)).toEqual([5, 4, 3, 2, 1].flatMap((t) => [t, t, t, t]));
  });

  test("top down, the same draft visits the tiers the other way round", () => {
    const { state, events } = start({
      players: [ana, ben, cal, dee],
      pool: makePool(40),
      settings: { tierOrder: "topDown" },
    });
    const rest = tickToEnd(state).events;
    expect(started([...events, ...rest]).map((e) => e.tier)).toEqual(
      [1, 2, 3, 4, 5].flatMap((t) => [t, t, t, t]),
    );
  });

  test("one very late tick gives the same result as ticking on time", () => {
    const late = must(first, tick, T0 + 10_000_000);
    expect(late.state).toEqual(state);
    expect(late.events).toEqual(events);
  });

  test("after the draft, ticks do nothing and actions are rejected", () => {
    expect(apply(state, tick, T0 + 99_000_000)).toEqual({ ok: true, state, events: [] });
    expect(apply(state, open("ana", 0), T0 + 99_000_000)).toEqual({
      ok: false,
      reason: "lot_closed",
    });
  });
});

describe("the break between lots", () => {
  const { state: opening } = start({ order: ["ana", "ben", "cal"] });
  const awardAt = T0 + 1_000 + BID_MS;
  const { state: inBreak } = must(must(opening, open("ana", 3), T0 + 1_000).state, tick, awardAt);
  const breakEnds = awardAt + LOT_BREAK_MS;

  test("after a lot is won there's no lot, and the next one is due after the break", () => {
    expect(inBreak.lot).toBeNull();
    expect(inBreak.nextLotAt).toBe(breakEnds);
    expect(nextDeadline(inBreak)).toBe(breakEnds);
  });

  test("actions during the break are rejected as lot_closed", () => {
    for (const action of [
      open("ben", 0),
      bid("cal", 5),
      { type: "setOffer", playerId: "ben", amount: 1 } as const,
    ]) {
      expect(apply(inBreak, action, breakEnds - 1)).toEqual({ ok: false, reason: "lot_closed" });
    }
    expect(canBid(inBreak, "cal", 5, breakEnds - 1)).toBe("lot_closed");
  });

  test("a tick before the break ends changes nothing", () => {
    expect(apply(inBreak, tick, breakEnds - 1)).toEqual({ ok: true, state: inBreak, events: [] });
  });

  test("a tick at the end of the break starts the next lot", () => {
    const { state, events } = must(inBreak, tick, breakEnds);
    expect(state.lot).toMatchObject({
      openerId: "ben",
      phase: "opening",
      deadline: breakEnds + OPEN_MS,
    });
    expect(state.nextLotAt).toBeNull();
    expect(events.map((e) => e.type)).toEqual(["lotStarted"]);
  });

  test("an opening offer just after the break, before any tick, is accepted", () => {
    const { events } = must(inBreak, open("ben", 2), breakEnds + 1);
    expect(events.map((e) => e.type)).toEqual(["lotStarted", "opened"]);
  });

  test("a draft started with a shorter break waits that long instead", () => {
    const { state: quick } = start({ order: ["ana", "ben", "cal"], settings: { lotBreakMs: 500 } });
    const { state } = must(must(quick, open("ana", 3), T0 + 1_000).state, tick, awardAt);
    expect(state.nextLotAt).toBe(awardAt + 500);
    expect(must(state, tick, awardAt + 500).state.lot).toMatchObject({ openerId: "ben" });
  });

  test("canBid agrees with apply about a lot that started without a tick", () => {
    expect(canBid(inBreak, "cal", 5, breakEnds + 1)).toBe("wrong_phase");
    expect(apply(inBreak, bid("cal", 5), breakEnds + 1)).toEqual({
      ok: false,
      reason: "wrong_phase",
    });
  });

  test("the time comes from the deadline, not the tick", () => {
    const { state } = must(opening, tick, T0 + OPEN_MS + BID_MS + LOT_BREAK_MS / 2);
    expect(state.nextLotAt).toBe(T0 + OPEN_MS + BID_MS + LOT_BREAK_MS);
  });
});

describe("resuming after a restart", () => {
  const GRACE_MS = 5_000;
  const resume = { type: "resume", graceMs: GRACE_MS } as const;
  const { state: opening } = start({ order: ["ana", "ben", "cal"] });
  const openDeadline = T0 + OPEN_MS;
  const { state: bidding } = must(opening, open("ana", 3), T0 + 1_000);
  const bidDeadline = T0 + 1_000 + BID_MS;
  const { state: inBreak } = must(bidding, tick, bidDeadline);
  const breakEnds = bidDeadline + LOT_BREAK_MS;

  test.each([
    {
      name: "an opening countdown that ran out",
      state: opening,
      deadline: openDeadline,
      now: openDeadline + 60_000,
      expected: openDeadline + 60_000 + GRACE_MS,
    },
    {
      name: "a bid countdown that ran out",
      state: bidding,
      deadline: bidDeadline,
      now: bidDeadline + 1,
      expected: bidDeadline + 1 + GRACE_MS,
    },
    {
      name: "a bid countdown about to run out",
      state: bidding,
      deadline: bidDeadline,
      now: bidDeadline - 1_000,
      expected: bidDeadline - 1_000 + GRACE_MS,
    },
    {
      name: "a bid countdown with time left",
      state: bidding,
      deadline: bidDeadline,
      now: bidDeadline - 6_000,
      expected: bidDeadline,
    },
    {
      name: "a bid countdown ending exactly at the grace",
      state: bidding,
      deadline: bidDeadline,
      now: bidDeadline - GRACE_MS,
      expected: bidDeadline,
    },
    {
      name: "a break that ran out",
      state: inBreak,
      deadline: breakEnds,
      now: breakEnds + 30_000,
      expected: breakEnds + 30_000 + GRACE_MS,
    },
    {
      name: "a break with time left",
      state: inBreak,
      deadline: breakEnds,
      now: breakEnds - 10_000,
      expected: breakEnds,
    },
  ])(
    "$name: the deadline becomes the later of it and now + grace",
    ({ state, deadline, now, expected }) => {
      expect(nextDeadline(state)).toBe(deadline);
      const result = must(state, resume, now);
      expect(nextDeadline(result.state)).toBe(expected);
      expect(result.events).toEqual([{ type: "resumed", deadline: expected }]);
      // Nothing else changes: nothing is awarded, and no lot starts.
      const restored = state.lot
        ? { ...result.state, lot: { ...result.state.lot!, deadline } }
        : { ...result.state, nextLotAt: deadline };
      expect(restored).toEqual(state);
    },
  );

  test("never awards a lot, however late", () => {
    const { state, events } = must(bidding, resume, bidDeadline + 3_600_000);
    expect(events.map((e) => e.type)).toEqual(["resumed"]);
    expect(state.lot).toMatchObject({
      artistId: bidding.lot!.artistId,
      highBid: { playerId: "ana", amount: 3 },
    });
    expect(state.players.ana!.lineup).toEqual([]);
  });

  test("the lot is awarded once the grace runs out, not before", () => {
    const now = bidDeadline + 60_000;
    const { state } = must(bidding, resume, now);
    expect(won(must(state, tick, now + GRACE_MS - 1).events)).toEqual([]);
    expect(apply(state, bid("ben", 4), now + GRACE_MS - 1)).toMatchObject({ ok: true });
    expect(won(must(state, tick, now + GRACE_MS).events)).toEqual([
      { type: "lotWon", playerId: "ana", artistId: bidding.lot!.artistId, price: 3 },
    ]);
  });

  test("a complete draft has nothing to resume", () => {
    const { state: complete } = tickToEnd(opening);
    expect(apply(complete, resume, T0 + 999_999_999)).toEqual({
      ok: true,
      state: complete,
      events: [],
    });
  });

  test.each([-1, 1.5, Number.NaN])("rejects a grace of %s", (graceMs) => {
    expect(apply(bidding, { type: "resume", graceMs }, bidDeadline)).toEqual({
      ok: false,
      reason: "invalid_amount",
    });
  });
});

describe("ending a lot early", () => {
  const { state: opening } = start({ order: ["ana", "ben", "cal"] });
  const opened = must(opening, open("ana", 3), T0 + 1_000).state;
  const passAt = T0 + 2_000;

  test("when the last possible bidder passes, the lot is won and the break starts then", () => {
    const afterBen = must(opened, pass("ben"), passAt - 500).state;
    const { state, events } = must(afterBen, pass("cal"), passAt);
    expect(events).toEqual([
      { type: "passed", playerId: "cal" },
      { type: "lotWon", playerId: "ana", artistId: opened.lot!.artistId, price: 3 },
    ]);
    expect(state.lot).toBeNull();
    expect(state.nextLotAt).toBe(passAt + LOT_BREAK_MS);
  });

  test("canPass agrees with apply", () => {
    expect(canPass(opened, "ben", passAt)).toBe("ok");
    expect(canPass(opened, "ana", passAt)).toBe("already_high_bidder");
    expect(canPass(opening, "ben", T0)).toBe("wrong_phase");
  });

  test("an opening offer nobody can outbid wins without waiting for the countdown", () => {
    // Everyone has 5, so nobody can raise an offer of 5.
    const { state } = start({ players: [ana, ben], settings: { budget: 5 } });
    const opener = state.lot!.openerId;
    const result = must(state, open(opener, 5), T0 + 1_000);
    expect(result.state.lot).toBeNull();
    expect(result.state.players[opener]!.lineup).toHaveLength(1);
  });

  test("a two-player draft where every opening offer is passed on completes", () => {
    let { state } = start({ players: [ana, ben], pool: makePool(20) });
    let at = T0;
    while (!isComplete(state)) {
      if (!state.lot) {
        state = must(state, tick, state.nextLotAt!).state;
        at = state.nextLotAt ?? state.lot!.deadline - OPEN_MS;
        continue;
      }
      const opener = state.lot.openerId;
      state = must(state, open(opener, 1), (at += 1_000)).state;
      const other = opener === "ana" ? "ben" : "ana";
      // Once the other lineup is full, nobody can outbid: the opening offer wins at once.
      if (state.players[other]!.lineup.length < LINEUP_SIZE) {
        state = must(state, pass(other), (at += 1_000)).state;
      }
      at = state.nextLotAt ?? at;
    }
    expect(Object.values(state.players).map((p) => p.lineup.length)).toEqual([5, 5]);
  });
});

describe("skipping the opening", () => {
  const { state: opening } = start({ order: ["ana", "ben", "cal"] });
  const artistId = opening.lot!.artistId;

  test("a skip hands the opening to the next player, with a fresh countdown", () => {
    const at = T0 + 3_000;
    const withOffer = must(opening, { type: "setOffer", playerId: "ana", amount: 4 }, at - 1).state;
    const { state, events } = must(withOffer, skip("ana"), at);
    expect(events).toEqual([
      { type: "skipped", playerId: "ana", openerId: "ben", deadline: at + OPEN_MS },
    ]);
    expect(state.lot).toMatchObject({
      artistId,
      phase: "opening",
      openerId: "ben",
      offerField: 1,
      skipped: ["ana"],
      deadline: at + OPEN_MS,
    });
    // The draft order still moves on from the lot's first opener.
    expect(state.openerIndex).toBe(0);
  });

  test("a player who skipped is out of the artist: they can't bid or pass", () => {
    let state = must(opening, skip("ana"), T0 + 1_000).state;
    state = must(state, open("ben", 1), T0 + 2_000).state;
    expect(canBid(state, "ana", 2, T0 + 3_000)).toBe("skipped");
    expect(apply(state, bid("ana", 2), T0 + 3_000)).toEqual({ ok: false, reason: "skipped" });
    expect(canPass(state, "ana", T0 + 3_000)).toBe("skipped");
    // Cal is the only one left to bid, so his pass ends the lot.
    const { events } = must(state, pass("cal"), T0 + 3_000);
    expect(won(events)).toEqual([{ type: "lotWon", playerId: "ben", artistId, price: 1 }]);
  });

  test("when only players who skipped could outbid the opener, the opener wins at once", () => {
    let state = must(opening, skip("ana"), T0 + 1_000).state;
    const broke = { ...state.players.cal!, budget: 0 };
    state = { ...state, players: { ...state.players, cal: broke } };
    const { events } = must(state, open("ben", 1), T0 + 2_000);
    expect(won(events)).toEqual([{ type: "lotWon", playerId: "ben", artistId, price: 1 }]);
  });

  test("if the new opener's countdown runs out, their offer field opens", () => {
    const state = must(opening, skip("ana"), T0 + 1_000).state;
    const { events } = must(state, tick, state.lot!.deadline);
    expect(events[0]).toMatchObject({ type: "opened", playerId: "ben", amount: 1 });
  });

  test("when everyone skips, nobody gets the artist and the next player opens a new one", () => {
    let state = must(opening, skip("ana"), T0 + 1_000).state;
    state = must(state, skip("ben"), T0 + 2_000).state;
    expect(openerAfterSkip(state)).toBeUndefined();
    const last = must(state, skip("cal"), T0 + 3_000);
    expect(last.events).toEqual([{ type: "lotDiscarded", playerId: "cal", artistId }]);
    expect(last.state.lot).toBeNull();
    expect(last.state.nextLotAt).toBe(T0 + 3_000 + LOT_BREAK_MS);
    expect(Object.values(last.state.players).every((p) => p.lineup.length === 0)).toBe(true);

    const next = must(last.state, tick, last.state.nextLotAt!);
    const [lot] = started(next.events);
    expect(lot).toMatchObject({ tier: TIER_COUNT, openerId: "ben" });
    expect(lot!.artistId).not.toBe(artistId);
    expect(next.state.pool.flat()).not.toContain(artistId);
  });

  test("when everyone else skipped, the last opener wins the artist at once", () => {
    let state = must(opening, skip("ana"), T0 + 1_000).state;
    state = must(state, skip("ben"), T0 + 2_000).state;
    const { events } = must(state, open("cal", 0), T0 + 3_000);
    expect(won(events)).toEqual([{ type: "lotWon", playerId: "cal", artistId, price: 0 }]);
  });

  test("the last opener's countdown running out claims the artist too", () => {
    let state = must(opening, skip("ana"), T0 + 1_000).state;
    state = must(state, skip("ben"), T0 + 2_000).state;
    const { events } = must(state, tick, state.lot!.deadline);
    expect(won(events)).toEqual([{ type: "lotWon", playerId: "cal", artistId, price: 0 }]);
  });

  test("players with full lineups are passed over", () => {
    const full = Array.from({ length: LINEUP_SIZE }, () => ({ artistId: "x", tier: 1, price: 0 }));
    const state = {
      ...opening,
      players: { ...opening.players, ben: { ...opening.players.ben!, lineup: full } },
    };
    expect(must(state, skip("ana"), T0 + 1_000).state.lot!.openerId).toBe("cal");
  });

  test("only the opener can skip, and only before opening", () => {
    expect(canSkip(opening, "ana", T0)).toBe("ok");
    expect(canSkip(opening, "ben", T0)).toBe("not_opener");
    const opened = must(opening, open("ana", 1), T0 + 1_000).state;
    expect(canSkip(opened, "ana", T0 + 1_000)).toBe("wrong_phase");
    expect(apply(opened, skip("ana"), T0 + 1_000)).toEqual({ ok: false, reason: "wrong_phase" });
  });

  test("the last opener can't skip the last artist left", () => {
    let state: DraftState = { ...opening, pool: opening.pool.map(() => []) };
    state = must(state, skip("ana"), T0 + 1_000).state;
    state = must(state, skip("ben"), T0 + 2_000).state;
    expect(canSkip(state, "cal", T0 + 2_000)).toBe("last_artist");
    expect(apply(state, skip("cal"), T0 + 2_000)).toEqual({ ok: false, reason: "last_artist" });
  });

  test("each skip uses one of the player's skips, and with none left they have to open", () => {
    const after = must(opening, skip("ana"), T0 + 1_000).state;
    expect(after.players.ana!.skipsLeft).toBe(2);
    expect(after.players.ben!.skipsLeft).toBe(3);

    const out: DraftState = {
      ...opening,
      players: { ...opening.players, ana: { ...opening.players.ana!, skipsLeft: 0 } },
    };
    expect(canSkip(out, "ana", T0 + 1_000)).toBe("no_skips_left");
    expect(apply(out, skip("ana"), T0 + 1_000)).toEqual({ ok: false, reason: "no_skips_left" });
  });

  test("dropping an artist uses the last skipper's skip too", () => {
    let state = must(opening, skip("ana"), T0 + 1_000).state;
    state = must(state, skip("ben"), T0 + 2_000).state;
    state = must(state, skip("cal"), T0 + 3_000).state;
    expect(Object.values(state.players).map((p) => p.skipsLeft)).toEqual(Array(3).fill(2));
  });

  test("a draft where every artist is skipped once before opening completes", () => {
    let { state } = start({ players: [ana, ben], pool: makePool(30) });
    let at = T0;
    while (!isComplete(state)) {
      if (!state.lot) {
        state = must(state, tick, state.nextLotAt!).state;
        at = state.lot!.deadline - OPEN_MS;
        continue;
      }
      if (state.lot.skipped.length === 0 && canSkip(state, state.lot.openerId, at) === "ok") {
        state = must(state, skip(state.lot.openerId), (at += 1_000)).state;
        continue;
      }
      const amount = minOpening(state, state.lot);
      state = must(state, open(state.lot.openerId, amount), (at += 1_000)).state;
      if (state.lot) state = must(state, tick, state.lot.deadline).state;
      at = state.nextLotAt ?? at;
    }
    expect(Object.values(state.players).map((p) => p.lineup.length)).toEqual([5, 5]);
  });
});

describe("tiers and openers over a draft", () => {
  // Ben wins every lot until his lineup is full: he bids $2 on other openers'
  // lots and wins his own at $1. Then Ana and Cal take turns.
  function draft() {
    let { state, events } = start({ order: ["ana", "ben", "cal"] });
    const all = [...events];
    while (!isComplete(state)) {
      const benFull = state.players.ben!.lineup.length >= LINEUP_SIZE;
      ({ state, events } = playLot(state, (opener) =>
        opener === "ben" || benFull ? [open(opener, 1)] : [open(opener, 1), bid("ben", 2)],
      ));
      all.push(...events);
    }
    return { state, events: all };
  }
  const { state, events } = draft();

  test("lots stay in the openers' tier while the round waits on someone, even after one player wins several", () => {
    expect(
      started(events)
        .slice(0, 6)
        .map((e) => e.tier),
    ).toEqual([5, 5, 5, 5, 5, 5]);
    expect(
      won(events)
        .slice(0, 5)
        .map((e) => e.playerId),
    ).toEqual(Array(5).fill("ben"));
  });

  test("a round puts up at most 3 more lots than players, and whoever misses out has an empty slot", () => {
    // Ben fills up on openers, Cal wins the round's 6th and last lot, and Ana gets none.
    expect(started(events).map((e) => e.tier)).toEqual([5, 5, 5, 5, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1]);
    expect(isComplete(state)).toBe(true);
    expect(lineupFor(state, "ana").map((e) => e.tier)).toEqual([1, 2, 3, 4]);
    expect(lineupFor(state, "cal").map((e) => e.tier)).toEqual([1, 2, 3, 4, 5]);
  });

  test("the opener rotates one player per lot, skips full lineups, and a round's last holdout opens the rest of it", () => {
    expect(started(events).map((e) => e.openerId)).toEqual([
      ...["ana", "ben", "cal", "ana", "ben"],
      // Ben is full from here on.
      "cal",
      // Each round, once Ana has an artist, Cal is the only one waiting, and opens.
      ...["ana", "cal", "ana", "cal", "ana", "cal", "ana", "cal"],
    ]);
  });

  test("lineupFor bills by tier, then price paid, highest first", () => {
    expect(lineupFor(state, "ben").map((e) => e.price)).toEqual([2, 2, 2, 1, 1]);
    const custom: DraftState = {
      ...state,
      players: {
        ...state.players,
        ana: {
          name: "Ana",
          budget: 0,
          skipsLeft: 0,
          lineup: [
            { artistId: "w", tier: 2, price: 3 },
            { artistId: "x", tier: 1, price: 5 },
            { artistId: "y", tier: 1, price: 9 },
            { artistId: "z", tier: 2, price: 7 },
          ],
        },
      },
    };
    expect(lineupFor(custom, "ana").map((e) => e.artistId)).toEqual(["y", "x", "z", "w"]);
    expect(custom.players.ana?.lineup[0]?.artistId).toBe("w");
    expect(lineupFor(custom, "zed")).toEqual([]);
    // compareBilling is the same order, for lineups saved outside a DraftState.
    const saved = [...custom.players.ana!.lineup].sort(compareBilling);
    expect(saved).toEqual(lineupFor(custom, "ana"));
  });
});

describe("rounds", () => {
  test("a draft starts in round 0 with no results", () => {
    expect(start().state.round).toEqual({ index: 0, results: [] });
  });

  test("each lot that ends joins the round's results, a dropped one with nobody", () => {
    let { state } = start({ order: ["ana", "ben", "cal"] });
    const first = state.lot!.artistId;
    state = playLot(state, () => [open("ana", 3)]).state;
    const second = state.lot!.artistId;
    state = playLot(state, () => [skip("ben"), skip("cal"), skip("ana")]).state;
    expect(state.round).toEqual({
      index: 0,
      results: [
        { artistId: first, playerId: "ana", price: 3 },
        { artistId: second, playerId: null, price: 0 },
      ],
    });
  });

  test("a round ends when its tier runs out, and the next round starts with no results", () => {
    // 20 artists make tiers of 4, fewer than a two-player round's 5 lots. Ben wins them all.
    let { state } = start({ players: [ana, ben], pool: makePool(20), order: ["ana", "ben"] });
    const tiers: number[] = [];
    for (let lot = 0; lot < 5; lot++) {
      tiers.push(state.lot!.tier);
      state = playLot(state, (opener) =>
        opener === "ben" ? [open("ben", 1)] : [open("ana", 1), bid("ben", 2)],
      ).state;
    }
    expect(tiers).toEqual([5, 5, 5, 5, 4]);
    expect(state.round.index).toBe(1);
    expect(state.round.results).toHaveLength(1);
  });

  test("a round ends once everyone it's waiting on has as many artists as there have been rounds", () => {
    let { state } = start({ order: ["ana", "ben", "cal"] });
    const tiers: number[] = [];
    const play = (script: (opener: string) => Action[]) => {
      tiers.push(state.lot!.tier);
      state = playLot(state, script).state;
    };
    // Openers: Ana wins her own lot and outbids Ben on his, then Cal and Ben win one each.
    play(() => [open("ana", 1)]);
    play(() => [open("ben", 1), bid("ana", 2)]);
    play(() => [open("cal", 1)]);
    play(() => [open("ben", 1)]);
    // Undercards: Ana's second opener stands in for one, so Cal and Ben are the ones waiting.
    play(() => [open("cal", 1)]);
    play(() => [open("ben", 1)]);
    expect(tiers).toEqual([5, 5, 5, 5, 4, 4]);
    expect(state.lot!.tier).toBe(3);
    expect(Object.values(state.players).map((p) => p.lineup.length)).toEqual([2, 2, 2]);
  });

  test("the draft ends after the last round, with an empty slot for a round someone missed", () => {
    // Ben outbids Ana on every lot of the openers' round, which fills his lineup.
    let { state } = start({ players: [ana, ben], order: ["ana", "ben"] });
    while (!isComplete(state)) {
      const benFull = state.players.ben!.lineup.length >= LINEUP_SIZE;
      state = playLot(state, (opener) =>
        opener === "ben" ? [open("ben", 1)] : benFull ? [] : [open("ana", 1), bid("ben", 2)],
      ).state;
    }
    expect(lineupFor(state, "ben").map((e) => e.tier)).toEqual([5, 5, 5, 5, 5]);
    expect(lineupFor(state, "ana").map((e) => e.tier)).toEqual([1, 2, 3, 4]);
  });
});

describe("randomness", () => {
  const draftWith = (seed: number) => {
    const { state, events } = start({ seed });
    const rest = tickToEnd(state);
    return { state: rest.state, events: [...events, ...rest.events] };
  };
  const picks = (seed: number) => started(draftWith(seed).events).map((e) => e.artistId);

  test("the same seed, pool and actions give the same events and final state", () => {
    expect(draftWith(7)).toEqual(draftWith(7));
  });

  test("different seeds give different orders and picks", () => {
    expect(picks(1)).not.toEqual(picks(2));
    const orders = new Set(
      Array.from({ length: 10 }, (_, seed) => start({ seed }).state.order.join()),
    );
    expect(orders.size).toBeGreaterThan(1);
  });

  test("the shuffled order is a permutation of the players", () => {
    for (let seed = 0; seed < 20; seed++) {
      expect([...start({ seed }).state.order].sort()).toEqual(["ana", "ben", "cal"]);
    }
  });

  test("no artist is ever picked twice", () => {
    for (let seed = 0; seed < 20; seed++) {
      const { state, events } = draftWith(seed);
      const ids = won(events).map((e) => e.artistId);
      expect(ids).toHaveLength(15);
      expect(new Set(ids).size).toBe(15);
      const lineups = Object.values(state.players).flatMap((p) => p.lineup.map((e) => e.artistId));
      expect(lineups.sort()).toEqual([...ids].sort());
      expect(state.pool.flat().some((id) => ids.includes(id))).toBe(false);
    }
  });
});

describe("purity", () => {
  const { state: opening } = start({ order: ["ana", "ben", "cal"] });
  const bidding = must(opening, open("ana", 5), T0 + 1_000).state;
  const cases: [string, DraftState, Action, number][] = [
    ["open", opening, open("ana", 3), T0 + 1],
    ["bid", bidding, bid("ben", 6), T0 + 2_000],
    ["award and start the next lot on one tick", bidding, tick, T0 + 99_000],
    ["the whole draft on one tick", opening, tick, T0 + 10_000_000],
    ["rejected bid", bidding, bid("ana", 6), T0 + 2_000],
  ];

  test.each(cases)("%s: same input, same result, input untouched", (_, state, action, now) => {
    // Frozen, so any mutation throws.
    const frozen = deepFreeze(jsonCopy(state));
    expect(apply(frozen, action, now)).toEqual(apply(frozen, action, now));
  });
});
