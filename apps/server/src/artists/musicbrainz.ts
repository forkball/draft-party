import { setTimeout as sleep } from "node:timers/promises";

/** MusicBrainz allows one request a second from each IP address. */
export const MUSICBRAINZ_GAP_MS = 1_100;

/** A request MusicBrainz turns away is tried again at most this many times. */
const RETRIES = 5;

/**
 * Spaces requests through `fetchFn` `gapMs` apart, however many callers share it, so the
 * server's MusicBrainz lookups stay under its limit together. A 503 or 429 means it wants
 * fewer: the request is tried again after a pause, and the gap grows until requests get through
 * again, since other clients behind the same address count too. After `RETRIES`, the refusal
 * is the answer.
 */
export function spaced(fetchFn: typeof fetch, gapMs = MUSICBRAINZ_GAP_MS): typeof fetch {
  let gap = gapMs;
  let next = 0;
  const call = async (
    input: Parameters<typeof fetch>[0],
    init: Parameters<typeof fetch>[1],
    retries: number,
  ): Promise<Response> => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gap;
    if (at > now) await sleep(at - now);
    const response = await fetchFn(input, init);
    if (response.status !== 503 && response.status !== 429) {
      gap = Math.max(gapMs, gap * 0.9);
      return response;
    }
    gap = Math.min(gap * 1.5, gapMs * 5);
    if (retries === 0) return response;
    await sleep(gap);
    return call(input, init, retries - 1);
  };
  return (input, init) => call(input, init, RETRIES);
}
