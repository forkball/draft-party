// Helpers shared by the tests. Not exported from the package.
import type { Action } from "./types.ts";

export const T0 = 1_000_000;
export const OPEN_MS = 15_000;
export const BID_MS = 10_000;

export const tick: Action = { type: "tick" };
export const setOffer = (playerId: string, amount: number): Action => ({
  type: "setOffer",
  playerId,
  amount,
});
export const open = (playerId: string, amount: number): Action => ({
  type: "open",
  playerId,
  amount,
});
export const bid = (playerId: string, amount: number): Action => ({
  type: "bid",
  playerId,
  amount,
});

export const pass = (playerId: string): Action => ({ type: "pass", playerId });
export const fold = (playerId: string): Action => ({ type: "fold", playerId });

/** A deep copy through JSON, which also checks that the value is plain JSON. */
export const jsonCopy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/** Freezes a value and everything in it, so any mutation throws. */
export function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object") {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}
