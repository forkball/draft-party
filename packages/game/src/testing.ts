// Helpers shared by the tests. Not exported from the package.
import type { LotAction } from "./auction.ts";
import { AUCTION_SETTINGS } from "./rules.ts";
import type { PlayerId } from "./types.ts";

export const T0 = 1_000_000;
/** The default countdowns, which a draft started without settings gets. */
export const OPEN_MS = AUCTION_SETTINGS.openTimeoutSec.default * 1000;
export const BID_MS = AUCTION_SETTINGS.bidTimeoutSec.default * 1000;

export const tick: LotAction = { type: "tick" };
export const setOffer = (playerId: string, amount: number): LotAction => ({
  type: "setOffer",
  playerId,
  amount,
});
export const open = (playerId: string, amount: number): LotAction => ({
  type: "open",
  playerId,
  amount,
});
export const bid = (playerId: string, amount: number): LotAction => ({
  type: "bid",
  playerId,
  amount,
});

export const pass = (playerId: string): LotAction => ({ type: "pass", playerId });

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
export const skip = (playerId: PlayerId) => ({ type: "skip", playerId }) as const;
