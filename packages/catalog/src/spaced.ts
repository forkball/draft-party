import { setTimeout as sleep } from "node:timers/promises";

/**
 * MusicBrainz allows one request a second from each IP address. Behind a shared address, as on
 * Fly or in a cloud session, a pace near that limit gets refused on a good share of requests,
 * so the default is half of it. A shorter gap isn't always faster: each refusal makes the gap
 * grow, and at 1100 on a home connection one backfill came out slower than at 2000.
 */
export const MUSICBRAINZ_GAP_MS = 2_000;

/** Deezer allows 50 requests every 5 seconds. */
export const DEEZER_GAP_MS = 120;

/**
 * A MusicBrainz gap from a setting such as `MUSICBRAINZ_GAP_MS`: whole milliseconds, at least
 * 1000, or the default when it's unset.
 */
export function parseMusicBrainzGap(value: string | undefined): number {
  if (value === undefined || value === "") return MUSICBRAINZ_GAP_MS;
  const gap = Number(value);
  if (!Number.isInteger(gap) || gap < 1000) {
    throw new Error(
      `MUSICBRAINZ_GAP_MS must be whole milliseconds, at least 1000 (MusicBrainz allows one request a second), not ${value}.`,
    );
  }
  return gap;
}

export interface SpacedOptions {
  /** Where requests go. Tests pass a fake one. */
  fetchFn?: typeof fetch;
  /**
   * How many times a request the service turns away is tried again before the refusal is the
   * answer. A server gives up so the lookup can fail and be retried later; a backfill keeps going.
   */
  retries?: number;
  /** How long each attempt may take, from when it's sent. */
  timeoutMs?: number;
}

/** Both services now and then hang; giving up lets the caller retry. */
const TIMEOUT_MS = 15_000;

/**
 * Spaces requests through one `fetch` `gapMs` apart, however many callers share it, so they stay
 * under a service's limit together. A 503 or 429 means the service wants fewer: the request is
 * tried again after a pause, and the gap grows until requests get through again, since other
 * clients behind the same address count too.
 *
 * Each attempt gets its own timeout in place of the caller's signal: a timeout set by the caller
 * would also count the wait for a turn and earlier attempts, and run out during a rate limit.
 */
export function spaced(
  gapMs: number,
  { fetchFn = fetch, retries = 5, timeoutMs = TIMEOUT_MS }: SpacedOptions = {},
): typeof fetch {
  let gap = gapMs;
  let next = 0;
  const call = async (
    input: Parameters<typeof fetch>[0],
    init: Parameters<typeof fetch>[1],
    left: number,
  ): Promise<Response> => {
    const now = Date.now();
    const at = Math.max(now, next);
    next = at + gap;
    if (at > now) await sleep(at - now);
    const response = await fetchFn(input, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    if (response.status !== 503 && response.status !== 429) {
      gap = Math.max(gapMs, gap * 0.9);
      return response;
    }
    gap = Math.min(gap * 1.5, gapMs * 5);
    if (left === 0) return response;
    await sleep(gap);
    return call(input, init, left - 1);
  };
  return (input, init) => call(input, init, retries);
}
