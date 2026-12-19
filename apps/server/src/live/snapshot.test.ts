import { AUCTION_SETTINGS, LOT_BREAK_MS, startDraft, type DraftState } from "@draft/game";
import { expect, test } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { readSnapshot } from "./snapshot.ts";

const NOW = 1_000_000;

function started(lotBreakMs?: number): DraftState {
  const result = startDraft({
    players: ["ana", "ben"].map((id) => ({ id, name: id })),
    pool: testCatalog().artists,
    settings: { lotBreakMs },
    seed: 42,
    now: NOW,
  });
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

/** As the database returns it. */
const saved = (state: DraftState): unknown => JSON.parse(JSON.stringify(state));

test("a snapshot keeps the break its draft started with", () => {
  expect(readSnapshot(saved(started(500)), NOW).settings.lotBreakMs).toBe(500);
});

test("a snapshot saved before the break was a setting gets the default break", () => {
  const { lotBreakMs: _, ...settings } = started(500).settings;
  const old = saved({ ...started(500), settings } as DraftState);
  expect(readSnapshot(old, NOW).settings).toEqual({ ...settings, lotBreakMs: LOT_BREAK_MS });
});

test("a snapshot keeps the tier order its draft started with", () => {
  expect(readSnapshot(saved(started()), NOW).settings.tierOrder).toBe("bottomUp");
});

test("a snapshot saved before the tier order was a setting goes top down, as it started", () => {
  const { tierOrder: _, ...settings } = started().settings;
  const old = saved({ ...started(), settings } as DraftState);
  expect(readSnapshot(old, NOW).settings.tierOrder).toBe("topDown");
});

test("a snapshot keeps its round", () => {
  const state = started();
  const round = { index: 2, results: [{ artistId: "x", playerId: null, price: 0 }] };
  expect(readSnapshot(saved({ ...state, round }), NOW).round).toEqual(round);
});

test("a snapshot saved before rounds is in the round of its lot's tier", () => {
  const { round: _, ...old } = started();
  // Openers first: the openers' lot is round 0.
  expect(readSnapshot(saved(old as DraftState), NOW).round).toEqual({ index: 0, results: [] });
  const headliners = { ...old, lot: { ...old.lot!, tier: 1 } };
  expect(readSnapshot(saved(headliners as DraftState), NOW).round).toEqual({
    index: 4,
    results: [],
  });
});

test("a snapshot keeps each player's skips left", () => {
  const state = started();
  const players = { ...state.players, ana: { ...state.players.ana!, skipsLeft: 2 } };
  expect(readSnapshot(saved({ ...state, players }), NOW).players.ana!.skipsLeft).toBe(2);
});

test("a snapshot saved before skips were limited gives every player the default skips", () => {
  const state = started();
  const players = Object.fromEntries(
    Object.entries(state.players).map(([id, { skipsLeft: _, ...player }]) => [id, player]),
  );
  const read = readSnapshot(saved({ ...state, players } as unknown as DraftState), NOW);
  expect(Object.values(read.players).map((p) => p.skipsLeft)).toEqual([
    AUCTION_SETTINGS.skipsPerPlayer.default,
    AUCTION_SETTINGS.skipsPerPlayer.default,
  ]);
});

test("a lot saved while Fold was its own action counts folds as passes", () => {
  const state = started();
  const lot = { ...state.lot!, passed: ["ana"], folded: ["ben", "ana"] };
  const read = readSnapshot(saved({ ...state, lot }), NOW);
  expect(read.lot).not.toHaveProperty("folded");
  expect(read.lot!.passed).toEqual(["ana", "ben"]);
});
