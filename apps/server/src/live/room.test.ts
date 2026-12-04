import {
  AUCTION_SETTINGS,
  LINEUP_SIZE,
  LOT_BREAK_MS,
  startDraft,
  type DraftState,
  type GameEvent,
} from "@draft/game";
import { describe, expect, test, vi } from "vitest";
import { testCatalog } from "../test/catalog.ts";
import { FakeTime } from "../test/time.ts";
import { LiveRoom, SAVE_RETRY_MS, type LiveRoomDeps } from "./room.ts";
import { picksOf, type DraftChange, type DraftStore } from "./store.ts";
import { toDraftArtists, toDraftView } from "./view.ts";

const T0 = 1_000_000;
const OPEN_MS = AUCTION_SETTINGS.openTimeoutSec.default * 1000;
const BID_MS = AUCTION_SETTINGS.bidTimeoutSec.default * 1000;
const [ANA, BEN, CAL] = ["ana", "ben", "cal"];

function started(players = [ANA, BEN, CAL]): DraftState {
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

function setup(state = started(), { resuming = false } = {}) {
  const time = new FakeTime(T0);
  const store = new FakeStore();
  const broadcasts: Broadcast[] = [];
  const order: string[] = [];
  const deps: LiveRoomDeps = {
    clock: time.clock,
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
    log: { error: vi.fn() },
  };
  const room = new LiveRoom("K7MPQ2", "room-id", state, 1, deps);
  if (!resuming) room.start();
  return { room, time, store, broadcasts, order, deps };
}

/** Lets queued steps run: the fake store resolves at once, so a few turns are enough. */
async function flush() {
  for (let i = 0; i < 5; i++) await new Promise((resolve) => setImmediate(resolve));
}

describe("LiveRoom", () => {
  test("snapshots the state for a viewer, with its version and the server's clock", () => {
    const state = started();
    const { room } = setup(state);
    expect(room.snapshot(BEN, T0 + 5)).toEqual({
      version: 1,
      view: toDraftView("K7MPQ2", state, BEN),
      artists: toDraftArtists(state),
      serverNow: T0 + 5,
    });
  });

  test("saves an action, then broadcasts it, then acknowledges it", async () => {
    const { room, store, broadcasts, time } = setup();
    time.now = T0 + 1_000;
    const ack = await room.act({ type: "open", playerId: ANA, amount: 2 });

    expect(ack).toEqual({ ok: true });
    expect(room.version).toBe(2);
    expect(room.state.lot).toMatchObject({
      phase: "bidding",
      highBid: { playerId: ANA, amount: 2 },
    });
    expect(store.saved).toEqual([
      {
        roomId: "room-id",
        version: 2,
        action: { type: "open", playerId: ANA, amount: 2 },
        now: T0 + 1_000,
        state: room.state,
        events: [{ type: "opened", playerId: ANA, amount: 2, deadline: T0 + 1_000 + BID_MS }],
      },
    ]);
    expect(broadcasts).toEqual([
      {
        version: 2,
        events: store.saved[0]!.events,
        serverNow: T0 + 1_000,
        savedVersions: [2],
      },
    ]);
  });

  test("broadcasts nothing until the save has finished", async () => {
    const { room, store, broadcasts } = setup();
    store.hold = true;
    const ack = room.act({ type: "open", playerId: ANA, amount: 2 });
    await flush();
    expect(broadcasts).toEqual([]);
    expect(room.version).toBe(1);

    store.release();
    expect(await ack).toEqual({ ok: true });
    expect(broadcasts.map((b) => b.version)).toEqual([2]);
  });

  test("versions go up by one for each saved change", async () => {
    const { room, broadcasts } = setup();
    await room.act({ type: "setOffer", playerId: ANA, amount: 1 });
    await room.act({ type: "open", playerId: ANA, amount: 1 });
    await room.act({ type: "bid", playerId: BEN, amount: 2 });
    await room.act({ type: "bid", playerId: CAL, amount: 3 });
    expect(broadcasts.map((b) => b.version)).toEqual([2, 3, 4, 5]);
    expect(room.version).toBe(5);
  });

  test("a rejected action is acknowledged with the rules' reason and changes nothing", async () => {
    const { room, store, broadcasts } = setup();
    const before = room.state;
    expect(await room.act({ type: "open", playerId: BEN, amount: 2 })).toEqual({
      ok: false,
      code: "not_opener",
    });
    expect(await room.act({ type: "bid", playerId: BEN, amount: 2 })).toEqual({
      ok: false,
      code: "wrong_phase",
    });
    expect(await room.act({ type: "open", playerId: ANA, amount: 31 })).toEqual({
      ok: false,
      code: "over_budget",
    });
    expect(store.saved).toEqual([]);
    expect(broadcasts).toEqual([]);
    expect(room.state).toBe(before);
    expect(room.version).toBe(1);
  });

  test("of two equal bids sent at once, the first is accepted and the second is too low", async () => {
    const { room, store } = setup();
    await room.act({ type: "open", playerId: ANA, amount: 1 });
    const acks = await Promise.all([
      room.act({ type: "bid", playerId: BEN, amount: 5 }),
      room.act({ type: "bid", playerId: CAL, amount: 5 }),
    ]);
    expect(acks).toEqual([{ ok: true }, { ok: false, code: "too_low" }]);
    expect(room.state.lot!.highBid).toEqual({ playerId: BEN, amount: 5 });
    expect(store.saved).toHaveLength(2);
  });

  test("actions queue behind a slow save, and are checked against the state it saved", async () => {
    const { room, store } = setup();
    await room.act({ type: "open", playerId: ANA, amount: 1 });
    store.hold = true;
    const first = room.act({ type: "bid", playerId: BEN, amount: 5 });
    const second = room.act({ type: "bid", playerId: CAL, amount: 5 });
    await flush();
    store.release();
    expect(await Promise.all([first, second])).toEqual([
      { ok: true },
      { ok: false, code: "too_low" },
    ]);
  });

  test("logs a step that throws, and retries a timer's step rather than stall", async () => {
    const { time, deps, room } = setup();
    const clock = deps.clock;
    deps.clock = () => {
      deps.clock = clock; // Only the once.
      throw new Error("clock broke");
    };
    time.runNext(); // the opening countdown runs out
    await flush();
    expect(deps.log.error).toHaveBeenCalledWith(
      expect.objectContaining({ code: "K7MPQ2", version: 1, action: "tick" }),
      "draft step failed",
    );
    expect(time.pending).toEqual([time.now + 1_000]);
    time.runNext();
    await flush();
    expect(room.version).toBe(2);
  });

  describe("when saving fails", () => {
    test("keeps the old state, broadcasts nothing and acknowledges server_error", async () => {
      const { room, store, broadcasts, deps } = setup();
      store.fail = true;
      const before = room.state;
      expect(await room.act({ type: "open", playerId: ANA, amount: 2 })).toEqual({
        ok: false,
        code: "server_error",
      });
      expect(room.state).toBe(before);
      expect(room.version).toBe(1);
      expect(broadcasts).toEqual([]);
      expect(deps.log.error).toHaveBeenCalledWith(
        expect.objectContaining({ code: "K7MPQ2", version: 2, action: "open" }),
        "draft save failed",
      );

      // The next action is made from the old state, at the same version.
      store.fail = false;
      expect(await room.act({ type: "open", playerId: ANA, amount: 2 })).toEqual({ ok: true });
      expect(store.saved.map((c) => c.version)).toEqual([2]);
    });

    test("retries a failed tick until it's saved", async () => {
      const { room, store, broadcasts, time } = setup();
      store.fail = true;
      time.runNext(); // the opening countdown runs out
      await flush();
      expect(broadcasts).toEqual([]);
      expect(room.state.lot!.phase).toBe("opening");
      // Not straight away: the database gets a moment.
      expect(time.pending).toEqual([T0 + OPEN_MS + SAVE_RETRY_MS]);

      store.fail = false;
      time.runNext();
      await flush();
      expect(room.state.lot).toMatchObject({
        phase: "bidding",
        highBid: { playerId: ANA, amount: 0 },
      });
      expect(broadcasts.map((b) => b.version)).toEqual([2]);
    });
  });

  describe("resume", () => {
    const GRACE_MS = 5_000;

    /** A room picked back up `downMs` after its opening countdown ran out. */
    function restarted(downMs: number) {
      const setupResult = setup(started(), { resuming: true });
      setupResult.time.now = T0 + OPEN_MS + downMs;
      return setupResult;
    }

    test("saves resume as the next version, then aims the timer at the grace's end", async () => {
      const { room, store, time } = restarted(60_000);
      const resumeAt = time.now;
      expect(await room.resume(GRACE_MS)).toEqual({ ok: true });
      expect(store.saved).toEqual([
        expect.objectContaining({
          version: 2,
          action: { type: "resume", graceMs: GRACE_MS },
          now: resumeAt,
          events: [{ type: "resumed", deadline: resumeAt + GRACE_MS }],
        }),
      ]);
      expect(room.version).toBe(2);
      expect(room.state.lot).toMatchObject({ phase: "opening", deadline: resumeAt + GRACE_MS });
      expect(time.pending).toEqual([resumeAt + GRACE_MS]);

      // The countdown carries on from there: the opener opens at $0 when it ends.
      time.runNext();
      await flush();
      expect(room.state.lot).toMatchObject({ phase: "bidding", highBid: { playerId: ANA } });
    });

    test("players can act during the grace", async () => {
      const { room } = restarted(60_000);
      await room.resume(GRACE_MS);
      expect(await room.act({ type: "open", playerId: ANA, amount: 3 })).toEqual({ ok: true });
      expect(room.state.lot!.highBid).toEqual({ playerId: ANA, amount: 3 });
    });

    test("a failed resume is retried, and refuses players' actions until it's saved", async () => {
      const { room, store, time, deps } = restarted(60_000);
      store.fail = true;
      expect(await room.resume(GRACE_MS)).toEqual({ ok: false, code: "server_error" });
      expect(deps.log.error).toHaveBeenCalledWith(
        expect.objectContaining({ action: "resume" }),
        "draft save failed",
      );
      // An open now would be applied after the deadline that passed.
      store.fail = false;
      expect(await room.act({ type: "open", playerId: ANA, amount: 3 })).toEqual({
        ok: false,
        code: "server_error",
      });
      expect(store.saved).toEqual([]);
      expect(time.pending).toEqual([time.now + SAVE_RETRY_MS]);

      time.runNext();
      await flush();
      expect(store.saved.map((c) => c.action.type)).toEqual(["resume"]);
      expect(room.state.lot).toMatchObject({ phase: "opening", deadline: time.now + GRACE_MS });
      expect(await room.act({ type: "open", playerId: ANA, amount: 3 })).toEqual({ ok: true });
    });
  });

  describe("countdowns", () => {
    test("aim one timer at the next deadline, and move it with every change", async () => {
      const { room, time } = setup();
      expect(time.pending).toEqual([T0 + OPEN_MS]);

      time.now = T0 + 2_000;
      await room.act({ type: "open", playerId: ANA, amount: 1 });
      expect(time.pending).toEqual([T0 + 2_000 + BID_MS]);

      time.now = T0 + 5_000;
      await room.act({ type: "bid", playerId: BEN, amount: 2 });
      expect(time.pending).toEqual([T0 + 5_000 + BID_MS]);
    });

    test("an opener who never acts opens at $0 when the opening countdown runs out", async () => {
      const { room, time, broadcasts } = setup();
      time.runNext();
      await flush();
      expect(room.state.lot).toMatchObject({
        phase: "bidding",
        highBid: { playerId: ANA, amount: 0 },
      });
      expect(broadcasts[0]!.events).toEqual([
        { type: "opened", playerId: ANA, amount: 0, deadline: T0 + OPEN_MS + BID_MS },
      ]);
    });

    test("an opener who typed an offer but didn't open opens at it", async () => {
      const { room, time, store } = setup();
      await room.act({ type: "setOffer", playerId: ANA, amount: 4 });
      // Saved, so a restart would still submit it.
      expect(store.saved[0]!.state.lot!.offerField).toBe(4);
      time.runNext();
      await flush();
      expect(room.state.lot!.highBid).toEqual({ playerId: ANA, amount: 4 });
    });

    test("an expired bid countdown awards the lot with no client action, then starts the next", async () => {
      const { room, time, broadcasts, store } = setup();
      const { artistId } = room.state.lot!;
      await room.act({ type: "open", playerId: ANA, amount: 1 });
      await room.act({ type: "bid", playerId: BEN, amount: 3 });

      time.runNext();
      await flush();
      expect(broadcasts.at(-1)!.events).toEqual([
        { type: "lotWon", playerId: BEN, artistId, price: 3 },
      ]);
      expect(room.state.players[BEN]).toMatchObject({ budget: 27, lineup: [{ price: 3 }] });
      expect(picksOf(store.saved.at(-1)!)).toEqual([
        { playerId: BEN, artistId, tier: 1, price: 3, lotNumber: 1 },
      ]);
      expect(time.pending).toEqual([T0 + BID_MS + LOT_BREAK_MS]);

      time.runNext();
      await flush();
      expect(broadcasts.at(-1)!.events).toEqual([
        expect.objectContaining({ type: "lotStarted", openerId: BEN }),
      ]);
    });

    test("a timer that fires early saves nothing and waits for the deadline", async () => {
      const { room, time, store } = setup();
      // As if the timer fired 1ms before the deadline it was set for.
      time.advance(OPEN_MS);
      time.now -= 1;
      await flush();
      expect(store.saved).toEqual([]);
      expect(room.version).toBe(1);
      expect(time.pending).toEqual([T0 + OPEN_MS]);
    });
  });

  test("a full draft completes once, with every lot won, and then stops its timer", async () => {
    const { room, time, store, deps } = setup();
    // Nobody acts: each opener opens at $0 and wins.
    while (time.pending.length > 0) {
      time.runNext();
      await flush();
    }
    expect(room.state.phase).toBe("complete");
    expect(store.saved.at(-1)!.events.at(-1)).toEqual({ type: "draftCompleted" });
    const picks = store.saved.flatMap((change) => picksOf(change));
    expect(picks).toHaveLength(3 * LINEUP_SIZE);
    expect(picks.map((p) => p.lotNumber)).toEqual(picks.map((_, i) => i + 1));
    expect(deps.onComplete).toHaveBeenCalledTimes(1);
    expect(deps.onComplete).toHaveBeenCalledWith(room);
  });

  describe("close", () => {
    test("waits for queued actions to be saved, and refuses new ones", async () => {
      const { room, store, broadcasts, time } = setup();
      store.hold = true;
      const queued = [
        room.act({ type: "open", playerId: ANA, amount: 1 }),
        room.act({ type: "bid", playerId: BEN, amount: 2 }),
      ];
      const closed = room.close();
      expect(await room.act({ type: "bid", playerId: CAL, amount: 3 })).toEqual({
        ok: false,
        code: "server_error",
      });

      let done = false;
      void closed.then(() => (done = true));
      await flush();
      expect(done).toBe(false);

      store.release();
      await closed;
      expect(await Promise.all(queued)).toEqual([{ ok: true }, { ok: true }]);
      expect(store.saved.map((c) => c.version)).toEqual([2, 3]);
      expect(broadcasts.map((b) => b.version)).toEqual([2, 3]);
      // And no countdown is left to fire.
      expect(time.pending).toEqual([]);
    });
  });

  describe("endWith", () => {
    test("runs after what's queued is saved, then refuses everything after it", async () => {
      const { room, store, broadcasts, time } = setup();
      store.hold = true;
      const opened = room.act({ type: "open", playerId: ANA, amount: 1 });
      const steps: string[] = [];
      const ended = room.endWith(async () => {
        steps.push(`end after version ${store.saved.at(-1)?.version}`);
        return { ok: true };
      });
      const behind = room.act({ type: "bid", playerId: BEN, amount: 2 });

      store.release();
      expect(await ended).toEqual({ ok: true });
      expect(await opened).toEqual({ ok: true });
      expect(steps).toEqual(["end after version 2"]);
      expect(await behind).toEqual({ ok: false, code: "draft_not_running" });
      expect(await room.act({ type: "bid", playerId: CAL, amount: 3 })).toEqual({
        ok: false,
        code: "draft_not_running",
      });
      expect(store.saved.map((c) => c.version)).toEqual([2]);
      expect(broadcasts.map((b) => b.version)).toEqual([2]);
      expect(time.pending).toEqual([]);
    });

    test("a countdown that runs out while the end runs saves nothing", async () => {
      const { room, store, time } = setup();
      let finish!: () => void;
      const ended = room.endWith(async () => {
        await new Promise<void>((resolve) => (finish = resolve));
        return { ok: true };
      });
      await flush();
      // The opening countdown fires, queueing a tick behind the end.
      time.runNext();
      finish();
      await ended;
      await flush();
      expect(store.saved).toEqual([]);
      expect(time.pending).toEqual([]);
    });

    test("a failed end leaves the draft running", async () => {
      const { room, time } = setup();
      expect(await room.endWith(async () => ({ ok: false }))).toEqual({ ok: false });
      expect(time.pending).toEqual([T0 + OPEN_MS]);
      expect(await room.act({ type: "open", playerId: ANA, amount: 1 })).toEqual({ ok: true });
    });
  });
});
