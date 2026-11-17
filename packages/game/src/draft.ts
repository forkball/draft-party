import * as auction from "./auction.ts";
import { getPlayer } from "./auction.ts";
import { randomInt, seedState, shuffle } from "./random.ts";
import type { RejectionReason } from "./reasons.ts";
import {
  AUCTION_SETTINGS,
  LINEUP_SIZE,
  LOT_BREAK_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  POOL_DEPTH_PER_PLAYER,
  TIER_COUNT,
} from "./rules.ts";
import type {
  Action,
  ApplyResult,
  DraftOptions,
  DraftState,
  GameEvent,
  LineupEntry,
  PlayerId,
  PoolArtist,
  StartResult,
} from "./types.ts";

/**
 * Starts a draft: shuffles the draft order (unless `order` is given), splits the
 * pool into tiers and puts the first lot up, already in `opening`.
 *
 * It checks all of its input, even though the room server validates it too.
 */
export function startDraft(options: DraftOptions): StartResult {
  const { players, pool, seed, now } = options;
  const ids = players.map((player) => player.id);
  if (ids.length < MIN_PLAYERS || ids.length > MAX_PLAYERS || hasDuplicates(ids)) {
    return { ok: false, reason: "invalid_players" };
  }
  if (options.order && !isPermutation(options.order, ids)) {
    return { ok: false, reason: "invalid_order" };
  }

  const settings = readSettings(options.settings ?? {});
  if (!settings) return { ok: false, reason: "invalid_settings" };

  const artistIds = pool.map((artist) => artist.id);
  if (hasDuplicates(artistIds) || !pool.every((artist) => Number.isFinite(artist.popularity))) {
    return { ok: false, reason: "invalid_pool" };
  }
  const tiers = splitTiers(pool);
  if (tiers.some((tier) => tier.length < POOL_DEPTH_PER_PLAYER * ids.length)) {
    return { ok: false, reason: "pool_too_small" };
  }

  let rngState = seedState(seed);
  let order = options.order;
  if (!order) [order, rngState] = shuffle(rngState, ids);

  const state: DraftState = {
    settings: { openTimeoutMs: settings.openTimeoutMs, bidTimeoutMs: settings.bidTimeoutMs },
    // `Object.fromEntries` makes an ID like "__proto__" an ordinary key.
    players: Object.fromEntries(
      players.map(({ id, name }) => [id, { name, budget: settings.budget, lineup: [] }]),
    ),
    lot: null,
    phase: "drafting",
    order: [...order],
    pool: tiers,
    artists: Object.fromEntries(pool.map((artist) => [artist.id, { ...artist }])),
    openerIndex: 0,
    nextLotAt: null,
    rngState,
  };
  const events: GameEvent[] = [];
  return { ok: true, state: startNextLot(state, 0, now, events), events };
}

/**
 * Applies one action at time `now`: everything due by then happens first (lots
 * open and are won, breaks end and the next lot starts), then the action.
 *
 * A rejection returns no state, as in the single-lot auction: the next `tick`
 * catches up on anything that was due.
 */
export function apply(state: DraftState, action: Action, now: number): ApplyResult {
  const events: GameEvent[] = [];
  state = advance(state, now, events);
  if (action.type === "tick") return { ok: true, state, events };
  return auction.act(state, action, now, events);
}

/** What `apply` would say to this bid at `now`, for the UI's bid button. */
export function canBid(
  state: DraftState,
  playerId: PlayerId,
  amount: number,
  now: number,
): "ok" | RejectionReason {
  return auction.bidRejection(advance(state, now, []), playerId, amount) ?? "ok";
}

/**
 * When the server should next `tick`: the lot's deadline, or the end of the
 * break between lots. `undefined` once the draft is complete.
 */
export function nextDeadline(state: DraftState): number | undefined {
  return state.lot?.deadline ?? state.nextLotAt ?? undefined;
}

export function isComplete(state: DraftState): boolean {
  return state.phase === "complete";
}

/** A player's lineup as it's billed: by tier, then by price paid, highest first. */
export function lineupFor(state: DraftState, playerId: PlayerId): LineupEntry[] {
  const lineup = getPlayer(state, playerId)?.lineup ?? [];
  return [...lineup].sort((a, b) => a.tier - b.tier || b.price - a.price);
}

/**
 * Sorts the pool by popularity (highest first, ties by ID) and splits it into
 * `TIER_COUNT` slices whose sizes differ by at most one. The larger slices are
 * the top tiers. Returns artist IDs, tier 1 first.
 */
export function splitTiers(pool: readonly PoolArtist[]): string[][] {
  const sorted = [...pool].sort(
    (a, b) => b.popularity - a.popularity || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
  const base = Math.floor(sorted.length / TIER_COUNT);
  const extra = sorted.length % TIER_COUNT;
  const tiers: string[][] = [];
  let start = 0;
  for (let i = 0; i < TIER_COUNT; i++) {
    const end = start + base + (i < extra ? 1 : 0);
    tiers.push(sorted.slice(start, end).map((artist) => artist.id));
    start = end;
  }
  return tiers;
}

// Resolves everything due by `now`, each at its own time, so a late timer gives
// the same result as one that fired on time.
function advance(state: DraftState, now: number, events: GameEvent[]): DraftState {
  for (;;) {
    const { lot, nextLotAt } = state;
    if (lot && lot.deadline <= now) {
      state = auction.resolveDeadline(state, events);
      if (!state.lot) state = afterLot(state, lot.deadline, events);
    } else if (!lot && nextLotAt !== null && nextLotAt <= now) {
      state = startNextLot(state, nextOpener(state), nextLotAt, events);
    } else {
      return state;
    }
  }
}

/** After a lot is won at `at`: the draft ends, or the break before the next lot starts. */
function afterLot(state: DraftState, at: number, events: GameEvent[]): DraftState {
  if (Object.values(state.players).every((p) => p.lineup.length >= LINEUP_SIZE)) {
    events.push({ type: "draftCompleted" });
    return { ...state, phase: "complete", nextLotAt: null };
  }
  return { ...state, nextLotAt: at + LOT_BREAK_MS };
}

/** Picks the next artist at random from the right tier and puts them up at `at`. */
function startNextLot(
  state: DraftState,
  openerIndex: number,
  at: number,
  events: GameEvent[],
): DraftState {
  const tierIndex = nextTierIndex(state);
  const tier = state.pool[tierIndex]!;
  const [pick, rngState] = randomInt(state.rngState, tier.length);
  const artistId = tier[pick]!;
  const openerId = state.order[openerIndex]!;
  const pool = state.pool.map((ids, i) =>
    i === tierIndex ? ids.filter((id) => id !== artistId) : ids,
  );

  const next = auction.startLot(
    { ...state, pool, openerIndex, nextLotAt: null, rngState },
    { artistId, tier: tierIndex + 1, openerId },
    at,
  );
  events.push({
    type: "lotStarted",
    artistId,
    tier: tierIndex + 1,
    openerId,
    deadline: next.lot!.deadline,
  });
  return next;
}

/**
 * The first tier, at or below `(fewest artists any player has) + 1`, that still
 * has artists. So the draft stays in a tier until everyone has caught up, and
 * moves down when a tier runs out.
 */
function nextTierIndex(state: DraftState): number {
  const fewest = Math.min(...Object.values(state.players).map((p) => p.lineup.length));
  const required = Math.min(fewest + 1, TIER_COUNT) - 1;
  const below = state.pool.findIndex((ids, i) => i >= required && ids.length > 0);
  if (below !== -1) return below;
  // The pool depth check leaves more artists than lots, so this only happens if
  // the lower tiers ran out first. Then the nearest tier above has some.
  let above = required - 1;
  while (above > 0 && state.pool[above]!.length === 0) above--;
  return above;
}

/** The next player in the draft order, after the last opener, whose lineup isn't full. */
function nextOpener(state: DraftState): number {
  const { order, openerIndex } = state;
  for (let step = 1; step <= order.length; step++) {
    const index = (openerIndex + step) % order.length;
    if (state.players[order[index]!]!.lineup.length < LINEUP_SIZE) return index;
  }
  // The draft completes once every lineup is full, so this isn't reached.
  return openerIndex;
}

function readSettings(input: NonNullable<DraftOptions["settings"]>) {
  const { budget: budgetRange, openTimeoutSec, bidTimeoutSec } = AUCTION_SETTINGS;
  const budget = input.budget ?? budgetRange.default;
  const openTimeoutMs = input.openTimeoutMs ?? openTimeoutSec.default * 1000;
  const bidTimeoutMs = input.bidTimeoutMs ?? bidTimeoutSec.default * 1000;
  const valid =
    inRange(budget, budgetRange.min, budgetRange.max) &&
    inRange(openTimeoutMs, openTimeoutSec.min * 1000, openTimeoutSec.max * 1000) &&
    inRange(bidTimeoutMs, bidTimeoutSec.min * 1000, bidTimeoutSec.max * 1000);
  return valid ? { budget, openTimeoutMs, bidTimeoutMs } : undefined;
}

function inRange(value: number, min: number, max: number) {
  return Number.isSafeInteger(value) && value >= min && value <= max;
}

function hasDuplicates(values: readonly string[]) {
  return new Set(values).size !== values.length;
}

function isPermutation(order: readonly string[], ids: readonly string[]) {
  return (
    order.length === ids.length && !hasDuplicates(order) && order.every((id) => ids.includes(id))
  );
}
