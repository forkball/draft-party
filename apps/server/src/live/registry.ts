import type { RoomError } from "../rooms/errors.ts";
import type { RoomService } from "../rooms/service.ts";
import type { Result } from "../shared/result.ts";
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

/**
 * Deletes a room for its owner, cancelling its draft if one is running. The
 * delete waits behind the bids the draft has already queued, and nothing after
 * it is saved, so the room isn't half deleted under a running draft. If the
 * delete fails, as it does for anyone but the owner, the draft carries on.
 */
export async function deleteRoom(
  rooms: Pick<RoomService, "deleteRoom">,
  liveRooms: LiveRooms,
  code: string,
  playerId: string,
): Promise<Result<void, RoomError>> {
  const remove = () => rooms.deleteRoom(code, playerId);
  const live = liveRooms.get(code);
  const result = live ? await live.endWith(remove) : await remove();
  if (!result.ok) return result;
  // Also catches a draft that started while the delete waited for the room's lock.
  const running = liveRooms.get(code);
  if (running) {
    liveRooms.delete(code);
    if (running !== live) await running.endWith(async () => ({ ok: true }));
  }
  return result;
}
