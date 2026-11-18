import type { LiveRoom } from "./room.ts";

/** The running drafts, by room code. */
export type LiveRooms = Map<string, LiveRoom>;

/**
 * Stops every room taking new actions, and waits for what they've queued to be
 * saved, for at most `timeoutMs`. Resolves with whether they all finished.
 */
export async function drainLiveRooms(rooms: LiveRooms, timeoutMs: number): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timedOut = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs);
  });
  const drained = Promise.all([...rooms.values()].map((room) => room.close())).then(() => true);
  try {
    return await Promise.race([drained, timedOut]);
  } finally {
    clearTimeout(timer);
  }
}
