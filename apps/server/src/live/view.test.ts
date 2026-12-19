import { apply, LOT_BREAK_MS, startDraft, type DraftState, type GameEvent } from "@draft/game";
import { describe, expect, test } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { eventsFor, toDraftArtists, toDraftView } from "./view.ts";

const NOW = 1_000_000;
const [ANA, BEN, CAL] = ["ana", "ben", "cal"];

function started(): DraftState {
  const result = startDraft({
    players: [ANA, BEN, CAL].map((id) => ({ id, name: id.toUpperCase() })),
    pool: testCatalog().artists,
    seed: 42,
    now: NOW,
    order: [ANA, BEN, CAL],
  });
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

/** Plays `lots` lots: the opener opens at $1 and nobody bids, so they win it. */
function afterLots(lots: number): { state: DraftState; now: number } {
  let state = started();
  let now = NOW;
  for (let i = 0; i < lots; i++) {
    const opened = apply(state, { type: "open", playerId: state.lot!.openerId, amount: 1 }, now);
    if (!opened.ok) throw new Error(opened.reason);
    // The end of the bid countdown and the break: the lot is won and the next one is up.
    now += state.settings.bidTimeoutMs + LOT_BREAK_MS;
    const ticked = apply(opened.state, { type: "tick" }, now);
    if (!ticked.ok) throw new Error(ticked.reason);
    state = ticked.state;
  }
  return { state, now };
}

describe("toDraftView", () => {
  test("sends what players need: the lot, budgets, lineups, the order, the round and the opener", () => {
    const { state } = afterLots(1);
    const view = toDraftView("K7MPQ2", state, BEN);
    expect(view).toEqual({
      code: "K7MPQ2",
      phase: "drafting",
      settings: state.settings,
      players: state.players,
      order: [ANA, BEN, CAL],
      round: {
        index: 0,
        results: [{ artistId: state.round.results[0]!.artistId, playerId: ANA, price: 1 }],
      },
      openerIndex: 1,
      lot: {
        artistId: state.lot!.artistId,
        tier: 5,
        openerId: BEN,
        phase: "opening",
        passed: [],
        skipped: [],
        deadline: state.lot!.deadline,
        offerField: 1,
      },
      nextLotAt: null,
      // The 40 test artists are 8 per tier, and two openers have come up.
      artistsLeftByTier: [8, 8, 8, 8, 6],
    });
    expect(view.players[ANA]!.lineup).toHaveLength(1);
  });

  test("never includes the random generator's state or a remaining artist", () => {
    // A lot in bidding, with lineups and a high bid, to cover every part of the view.
    const { state, now } = afterLots(4);
    const opened = apply(state, { type: "open", playerId: state.lot!.openerId, amount: 2 }, now);
    if (!opened.ok) throw new Error(opened.reason);
    const remaining = opened.state.pool.flat();
    expect(remaining.length).toBeGreaterThan(0);

    for (const viewer of [ANA, BEN, CAL]) {
      const view = toDraftView("K7MPQ2", opened.state, viewer);
      expect(view).not.toHaveProperty("rngState");
      expect(view).not.toHaveProperty("pool");
      expect(view).not.toHaveProperty("artists");
      // Not anywhere, under any name: no ID from the remaining pool, and not the generator's state.
      const json = JSON.stringify(view);
      for (const id of remaining) expect(json).not.toContain(`"${id}"`);
      expect(json).not.toContain(String(opened.state.rngState));
    }
  });

  test("only the opener sees their offer field", () => {
    const state = started();
    const typed = apply(state, { type: "setOffer", playerId: ANA, amount: 7 }, NOW);
    if (!typed.ok) throw new Error(typed.reason);

    expect(toDraftView("K7MPQ2", typed.state, ANA).lot!.offerField).toBe(7);
    for (const viewer of [BEN, CAL, "someone-else"]) {
      expect(toDraftView("K7MPQ2", typed.state, viewer).lot).not.toHaveProperty("offerField");
    }
  });

  test("shows the high bid once the lot is open", () => {
    const state = started();
    const opened = apply(state, { type: "open", playerId: ANA, amount: 3 }, NOW);
    if (!opened.ok) throw new Error(opened.reason);
    expect(toDraftView("K7MPQ2", opened.state, BEN).lot).toMatchObject({
      phase: "bidding",
      highBid: { playerId: ANA, amount: 3 },
    });
  });

  test("doesn't share objects with the state", () => {
    const state = started();
    const view = toDraftView("K7MPQ2", state, ANA);
    view.order.push("mallory");
    view.players[ANA]!.budget = 0;
    expect(state.order).toEqual([ANA, BEN, CAL]);
    expect(state.players[ANA]!.budget).toBe(30);
  });
});

describe("toDraftArtists", () => {
  test("names every artist in the pool with their tier", () => {
    const artists = toDraftArtists(started());
    expect(Object.keys(artists)).toHaveLength(40);
    expect(artists["artist-1"]).toEqual({ name: "Artist 1", tier: 1 });
    expect(artists["artist-8"]).toEqual({ name: "Artist 8", tier: 1 });
    expect(artists["artist-9"]).toEqual({ name: "Artist 9", tier: 2 });
    expect(artists["artist-40"]).toEqual({ name: "Artist 40", tier: 5 });
  });
});

describe("eventsFor", () => {
  const events: GameEvent[] = [
    { type: "offerChanged", playerId: ANA, amount: 7 },
    { type: "opened", playerId: ANA, amount: 7, deadline: NOW },
    { type: "bidAccepted", playerId: BEN, amount: 8, deadline: NOW },
  ];

  test("keeps the opener's offer changes for the opener alone", () => {
    expect(eventsFor(events, ANA)).toEqual(events);
    for (const viewer of [BEN, CAL, "someone-else"]) {
      expect(eventsFor(events, viewer)).toEqual(events.slice(1));
    }
  });
});
