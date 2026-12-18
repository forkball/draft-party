import type { DraftArtists, DraftSnapshot, DraftView } from "@draft/api";
import {
  apply,
  isComplete,
  nextDeadline,
  type Action,
  type DraftState,
  type GameEvent,
  type PlayerAction,
  type PlayerId,
  type RejectionReason,
} from "@draft/game";
import type { DraftStore } from "./store.ts";
import type { Logger } from "../shared/logger.ts";
import { toDraftArtists, toDraftView } from "./view.ts";

/** `setTimeout` and `clearTimeout`, so tests can run the countdowns on fake time. */
export interface Scheduler {
  setTimeout(callback: () => void, delayMs: number): unknown;
  clearTimeout(handle: unknown): void;
}

export const realScheduler: Scheduler = {
  setTimeout: (callback, delayMs) => setTimeout(callback, delayMs),
  clearTimeout: (handle) => clearTimeout(handle as NodeJS.Timeout),
};

/**
 * After a failed save, the timer waits at least this long before retrying a
 * tick, so a database outage isn't retried in a tight loop.
 */
export const SAVE_RETRY_MS = 1_000;

export interface LiveRoomDeps {
  /** Epoch milliseconds. */
  clock: () => number;
  scheduler: Scheduler;
  store: DraftStore;
  /**
   * Tells the room's players about a saved change. Called before the action is
   * acknowledged, so a player hears about their own bid in the update first.
   */
  broadcast: (room: LiveRoom, events: GameEvent[], serverNow: number) => void;
  /** Called once, after the change that completes the draft is saved and broadcast. */
  onComplete: (room: LiveRoom) => void;
  /**
   * Milliseconds from any fixed point, never going back, for how long steps take. Not
   * `clock`, which can jump when the system time is corrected.
   */
  stopwatch: () => number;
  /** A step that takes at least this long, from queued to answered, is logged with its timings. */
  slowStepMs: number;
  log: Pick<Logger, "warn" | "error">;
}

/** Where a step's time went, in milliseconds. A part the step never reached is left out. */
interface StepTiming {
  queuedMs: number;
  saveMs?: number;
  broadcastMs?: number;
}

export type ActionResult =
  { ok: true } | { ok: false; code: RejectionReason | "server_error" | "draft_not_running" };

/**
 * A draft that's running, held in memory by the one API machine. It takes
 * players' actions and its own countdown ticks one at a time, through one queue,
 * so the first bid at an amount is the one that counts. Each step is saved before
 * anyone hears about it, and the room keeps one timer, aimed at the state's next
 * deadline.
 */
export class LiveRoom {
  /** Fixed for the whole draft, so it's worked out once. */
  readonly artists: DraftArtists;

  #state: DraftState;
  #version: number;
  #queue: Promise<unknown> = Promise.resolve();
  #timer: unknown;
  #closed = false;
  /** Ended early: what was queued behind the end is refused rather than saved. */
  #ended = false;
  /** Set until a `resume` is saved: until then, nothing else is applied. */
  #resumeGraceMs: number | undefined;

  constructor(
    readonly code: string,
    readonly roomId: string,
    state: DraftState,
    version: number,
    private readonly deps: LiveRoomDeps,
  ) {
    this.#state = state;
    this.#version = version;
    this.artists = toDraftArtists(state);
  }

  /** The latest saved state. */
  get state(): DraftState {
    return this.#state;
  }

  /** The latest saved state's version. */
  get version(): number {
    return this.#version;
  }

  /** What `viewerId` sees of the latest saved state. */
  view(viewerId: PlayerId): DraftView {
    return toDraftView(this.code, this.#state, viewerId);
  }

  /** Everything `viewerId` needs to show the draft from scratch. */
  snapshot(viewerId: PlayerId, serverNow: number): DraftSnapshot {
    return {
      version: this.#version,
      view: this.view(viewerId),
      artists: this.artists,
      serverNow,
    };
  }

  /** Starts the countdowns. */
  start(): void {
    this.#arm();
  }

  /**
   * Starts a draft picked back up after a restart, instead of `start`. It saves
   * a `resume` first, which gives a countdown that ran out while the server was
   * down `graceMs` from now. Until that's saved, players' actions are refused,
   * because applying one would award the lot whose deadline passed. A failed
   * save is retried. Resolves once the first attempt is saved or has failed.
   */
  resume(graceMs: number): Promise<ActionResult> {
    this.#resumeGraceMs = graceMs;
    return this.#enqueue({ type: "resume", graceMs });
  }

  /** Queues a player's action. Resolves once it's saved and broadcast, or refused. */
  act(action: PlayerAction): Promise<ActionResult> {
    if (this.#ended) return Promise.resolve({ ok: false, code: "draft_not_running" });
    // Shutting down: what's queued gets saved, but nothing new is taken.
    if (this.#closed) return Promise.resolve({ ok: false, code: "server_error" });
    return this.#enqueue(action);
  }

  /** Stops taking actions and ticks. Resolves once everything already queued has been saved. */
  async close(): Promise<void> {
    this.#closed = true;
    this.#disarm();
    await this.#queue;
  }

  /**
   * Ends the draft before it completes. `end` runs in the queue, after what's
   * already queued is saved, and does whatever ending means, like deleting the
   * room. If it succeeds, the room stops for good, and what queued behind it is
   * refused with `draft_not_running`. If it fails, the draft carries on.
   */
  endWith<R extends { ok: boolean }>(end: () => Promise<R>): Promise<R> {
    const step = this.#queue.then(async () => {
      const result = await end();
      if (result.ok) {
        this.#ended = true;
        this.#closed = true;
        this.#disarm();
      }
      return result;
    });
    this.#queue = step.catch(() => {});
    return step;
  }

  #enqueue(action: Action): Promise<ActionResult> {
    const queuedAt = this.deps.stopwatch();
    const step = this.#queue.then(() => this.#step(action, queuedAt));
    // A step never rejects, but the queue must keep going even if one did.
    this.#queue = step.catch(() => {});
    return step;
  }

  /** Never rejects: whatever fails is logged here, for every caller, timers included. */
  async #step(action: Action, queuedAt: number): Promise<ActionResult> {
    const timing: StepTiming = { queuedMs: this.deps.stopwatch() - queuedAt };
    let result: ActionResult;
    try {
      result = await this.#run(action, timing);
    } catch (error) {
      this.deps.log.error(
        { err: error, code: this.code, version: this.#version, action: action.type },
        "draft step failed",
      );
      // Retried like a failed save, so a draft never stalls on one bad tick.
      if (action.type === "tick" || action.type === "resume") this.#arm(SAVE_RETRY_MS);
      result = { ok: false, code: "server_error" };
    }
    this.#reportIfSlow(action, queuedAt, timing, result);
    return result;
  }

  /** So a laggy draft shows whether the time went to the queue, the save or the broadcast. */
  #reportIfSlow(action: Action, queuedAt: number, timing: StepTiming, result: ActionResult) {
    const totalMs = this.deps.stopwatch() - queuedAt;
    if (totalMs < this.deps.slowStepMs) return;
    this.deps.log.warn(
      {
        code: this.code,
        version: this.#version,
        action: action.type,
        result: result.ok ? "ok" : result.code,
        totalMs,
        ...timing,
      },
      "slow draft step",
    );
  }

  async #run(action: Action, timing: StepTiming): Promise<ActionResult> {
    const { clock, stopwatch, store, broadcast, onComplete, log } = this.deps;
    if (this.#ended) return { ok: false, code: "draft_not_running" };
    if (this.#resumeGraceMs !== undefined && action.type !== "resume") {
      return { ok: false, code: "server_error" };
    }
    const now = clock();
    const result = apply(this.#state, action, now);
    if (!result.ok) return { ok: false, code: result.reason };
    const { state, events } = result;
    const automatic = action.type === "tick" || action.type === "resume";
    // A timer that fired a little early, or a draft with nothing to resume.
    if (events.length === 0 && automatic) {
      this.#resumeGraceMs = undefined;
      this.#arm();
      return { ok: true };
    }

    const version = this.#version + 1;
    const saveStarted = stopwatch();
    try {
      await store.save({ roomId: this.roomId, version, action, now, state, events });
      timing.saveMs = stopwatch() - saveStarted;
    } catch (error) {
      timing.saveMs = stopwatch() - saveStarted;
      // Nothing changed and nobody was told. The timer retries a failed tick.
      log.error({ err: error, code: this.code, version, action: action.type }, "draft save failed");
      this.#arm(automatic ? SAVE_RETRY_MS : 0);
      return { ok: false, code: "server_error" };
    }

    if (action.type === "resume") this.#resumeGraceMs = undefined;
    this.#state = state;
    this.#version = version;
    const broadcastStarted = stopwatch();
    try {
      broadcast(this, events, clock());
    } catch (error) {
      // Saved is saved: players catch up with the next update, or by rejoining.
      log.error({ err: error, code: this.code, version }, "draft broadcast failed");
    }
    timing.broadcastMs = stopwatch() - broadcastStarted;
    this.#arm();
    if (isComplete(state)) onComplete(this);
    return { ok: true };
  }

  /**
   * Aims the timer at the next deadline, replacing any earlier one. While a
   * `resume` hasn't been saved, it retries that instead.
   */
  #arm(minDelayMs = 0) {
    this.#disarm();
    const resuming = this.#resumeGraceMs !== undefined;
    const deadline = resuming ? this.deps.clock() : nextDeadline(this.#state);
    if (this.#closed || deadline === undefined) return;
    const delay = Math.max(deadline - this.deps.clock(), minDelayMs, 0);
    this.#timer = this.deps.scheduler.setTimeout(() => {
      this.#timer = undefined;
      const graceMs = this.#resumeGraceMs;
      // Behind any actions already queued.
      void this.#enqueue(graceMs === undefined ? { type: "tick" } : { type: "resume", graceMs });
    }, delay);
  }

  #disarm() {
    if (this.#timer === undefined) return;
    this.deps.scheduler.clearTimeout(this.#timer);
    this.#timer = undefined;
  }
}
