import { flushSync } from "svelte";
import { vi } from "vitest";

type Handler = (...args: never[]) => unknown;

/** Just enough of a Socket.IO client socket, driven by the test. */
export class FakeSocket {
  active = false;
  handlers = new Map<string, Set<Handler>>();
  emitWithAck = vi.fn<(event: string, payload: unknown) => Promise<unknown>>();
  connect = vi.fn(() => {
    this.active = true;
  });
  disconnect = vi.fn(() => {
    this.active = false;
  });
  on(event: string, handler: Handler) {
    if (!this.handlers.has(event)) this.handlers.set(event, new Set());
    this.handlers.get(event)!.add(handler);
  }
  off(event: string, handler: Handler) {
    this.handlers.get(event)?.delete(handler);
  }
  timeout() {
    return this;
  }
  /** Delivers an event from the server. */
  async receive(event: string, ...args: unknown[]) {
    for (const handler of this.handlers.get(event) ?? [])
      await (handler as Handler)(...(args as never[]));
    flushSync();
  }
}
