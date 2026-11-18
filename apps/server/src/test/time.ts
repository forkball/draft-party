import type { Scheduler } from "../live/room.ts";

/** A clock and a scheduler that only move when a test says so. */
export class FakeTime implements Scheduler {
  #timers = new Map<number, { at: number; callback: () => void }>();
  #nextId = 1;

  constructor(public now: number) {}

  readonly clock = () => this.now;

  setTimeout(callback: () => void, delayMs: number): number {
    const id = this.#nextId++;
    this.#timers.set(id, { at: this.now + delayMs, callback });
    return id;
  }

  clearTimeout(handle: unknown): void {
    this.#timers.delete(handle as number);
  }

  /** When the pending timers are due, earliest first. */
  get pending(): number[] {
    return [...this.#timers.values()].map((timer) => timer.at).sort((a, b) => a - b);
  }

  /**
   * Moves the clock `ms` forward, firing each timer that comes due on the way, at
   * its own time. A timer only queues work, so tests still wait for it to finish.
   */
  advance(ms: number): void {
    const end = this.now + ms;
    for (;;) {
      const due = [...this.#timers].sort(([, a], [, b]) => a.at - b.at)[0];
      if (!due || due[1].at > end) break;
      this.#timers.delete(due[0]);
      this.now = Math.max(this.now, due[1].at);
      due[1].callback();
    }
    this.now = end;
  }

  /** Moves the clock to the next pending timer and fires it. */
  runNext(): void {
    const at = this.pending[0];
    if (at === undefined) throw new Error("no timer is pending");
    this.advance(Math.max(0, at - this.now));
  }
}
