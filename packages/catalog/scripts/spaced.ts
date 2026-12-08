import { setTimeout as sleep } from "node:timers/promises";

/**
 * MusicBrainz allows one request a second from each IP address. Behind a shared address, as
 * in a cloud session, a pace near that limit gets refused on a good share of requests, so the
 * default is half of it. `MUSICBRAINZ_GAP_MS` sets another gap, at least 1000. A shorter one
 * isn't always faster: each refusal makes the gap grow, and at 1100 on a home connection one
 * run came out slower than at 2000.
 */
export const MUSICBRAINZ_GAP_MS = musicbrainzGap(process.env.MUSICBRAINZ_GAP_MS);

function musicbrainzGap(value: string | undefined): number {
  if (value === undefined || value === "") return 2000;
  const gap = Number(value);
  if (!Number.isInteger(gap) || gap < 1000) {
    throw new Error(
      `MUSICBRAINZ_GAP_MS must be whole milliseconds, at least 1000 (MusicBrainz allows one request a second), not ${value}.`,
    );
  }
  return gap;
}
/** Deezer allows 50 requests every 5 seconds. */
export const DEEZER_GAP_MS = 120;
/** Both services now and then hang; giving up lets the caller retry. */
const TIMEOUT_MS = 15_000;

/**
 * Spaces requests `gapMs` apart. A 503 or 429 means the service wants fewer, so the request
 * is retried after a pause and the gap grows until requests get through again: MusicBrainz
 * counts requests per IP address, and other clients behind the same address use up some of
 * the allowance.
 *
 * Each attempt gets its own timeout, from when it's sent, in place of the caller's signal: a
 * timeout set by the caller would also count the wait for a turn and earlier attempts, and
 * run out during a rate limit.
 */
export function spaced(gapMs: number): typeof fetch {
  let gap = gapMs;
  let next = 0;
  const call: typeof fetch = async (input, init) => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gap;
    await sleep(at - now);
    const response = await fetch(input, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (response.status !== 503 && response.status !== 429) {
      gap = Math.max(gapMs, gap * 0.9);
      return response;
    }
    gap = Math.min(gap * 1.5, gapMs * 5);
    await sleep(gap);
    return call(input, init);
  };
  return call;
}
