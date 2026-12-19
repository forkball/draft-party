import { AUCTION_SETTINGS, startDraft, type DraftState, type GameEvent } from "@draft/game";
import { vi } from "vitest";
import { LiveRoom, type LiveRoomDeps } from "../live/room.ts";
import type { DraftChange, DraftStore } from "../live/store.ts";
import { testCatalog } from "./catalog.ts";
import { FakeTime } from "./time.ts";

export const T0 = 1_000_000;
export const OPEN_MS = AUCTION_SETTINGS.openTimeoutSec.default * 1000;
export const BID_MS = AUCTION_SETTINGS.bidTimeoutSec.default * 1000;
export const [ANA, BEN, CAL] = ["ana", "ben", "cal"];

export function started(players = [ANA, BEN, CAL]): DraftState {
  const result = startDraft({
    players: players.map((id) => ({ id, name: id.toUpperCase() })),
    pool: testCatalog().artists,
    seed: 42,
    now: T0,
    order: players,
  });
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

/** A store that keeps changes in memory. `fail` makes saves throw; `hold` makes them wait. */
class FakeStore implements DraftStore {
  saved: DraftChange[] = [];
  fail = false;
  #held: (() => void)[] = [];
  hold = false;

  async save(change: DraftChange) {
    if (this.hold) await new Promise<void>((resolve) => this.#held.push(resolve));
    if (this.fail) throw new Error("the database is down");
    this.saved.push(change);
  }

  release() {
    this.hold = false;
    for (const resolve of this.#held.splice(0)) resolve();
  }
}

interface Broadcast {
  version: number;
  events: GameEvent[];
  serverNow: number;
  /** What was saved when it went out. */
  savedVersions: number[];
}

/** A room on fake time, with steps that take `slowStepMs` or more logged. */
export function setup(state = started(), { resuming = false, slowStepMs = Infinity } = {}) {
  const time = new FakeTime(T0);
  const store = new FakeStore();
  const broadcasts: Broadcast[] = [];
  const order: string[] = [];
  const deps: LiveRoomDeps = {
    clock: time.clock,
    stopwatch: time.clock,
    scheduler: time,
    store,
    broadcast: (room, events, serverNow) => {
      order.push(`broadcast ${room.version}`);
      broadcasts.push({
        version: room.version,
        events,
        serverNow,
        savedVersions: store.saved.map((c) => c.version),
      });
    },
    onComplete: vi.fn(),
    slowStepMs,
    log: { warn: vi.fn(), error: vi.fn() },
  };
  const room = new LiveRoom("K7MPQ2", "room-id", state, 1, deps);
  if (!resuming) room.start();
  return { room, time, store, broadcasts, order, deps };
}

/** Lets queued steps run: the fake store resolves at once, so a few turns are enough. */
export async function flush() {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
}
