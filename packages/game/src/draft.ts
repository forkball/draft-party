import * as auction from "./auction.ts";
import { randomInt, seedState, shuffle } from "./random.ts";
import type { RejectionReason } from "./reasons.ts";
import {
  AUCTION_SETTINGS,
  DEFAULT_TIER_ORDER,
  LINEUP_SIZE,
  LOT_BREAK_MS,
  MAX_LOT_BREAK_MS,
  MAX_PLAYERS,
  MIN_PLAYERS,
  POOL_DEPTH_PER_PLAYER,
  TIER_COUNT,
  TIER_ORDERS,
} from "./rules.ts";
import type {
  Action,
  ApplyResult,
  DraftOptions,
  DraftState,
  GameEvent,
  LineupEntry,
  Lot,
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

  const { budget, skipsPerPlayer, ...timeouts } = settings;
  const state: DraftState = {
    settings: timeouts,
    // `Object.fromEntries` makes an ID like "__proto__" an ordinary key.
    players: Object.fromEntries(
      players.map(({ id, name }) => [id, { name, budget, lineup: [], skipsLeft: skipsPerPlayer }]),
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
  // Before anything due is resolved: that's the point of it.
  if (action.type === "resume") return resume(state, action.graceMs, now);
  const events: GameEvent[] = [];
  state = advance(state, now, events);
  if (action.type === "tick") return { ok: true, state, events };
  if (action.type === "skip") return skip(state, action.playerId, now, events);
  const hadLot = state.lot !== null;
  const result = auction.act(state, action, now, events);
  // A pass can end the lot early: then the break starts now.
  if (result.ok && hadLot && !result.state.lot) {
    return { ok: true, state: afterLot(result.state, now, events), events };
  }
  return result;
}

/** What `apply` would say to a pass at `now`, for the UI's button. */
export function canPass(
  state: DraftState,
  playerId: PlayerId,
  now: number,
): "ok" | RejectionReason {
  return auction.passRejection(advance(state, now, []), playerId) ?? "ok";
}

/** What `apply` would say to a skip at `now`, for the UI's skip button. */
export function canSkip(
  state: DraftState,
  playerId: PlayerId,
  now: number,
): "ok" | RejectionReason {
  return skipRejection(advance(state, now, []), playerId) ?? "ok";
}

/**
 * Who opens the current lot if its opener skips: the next player in draft order
 * with room in their lineup who hasn't skipped it yet. `undefined` if there's
 * nobody, so a skip would discard the artist.
 */
export function openerAfterSkip(
  state: Pick<DraftState, "order" | "players"> & { lot: Pick<Lot, "openerId" | "skipped"> | null },
): PlayerId | undefined {
  const { order, players, lot } = state;
  if (!lot) return undefined;
  const start = order.indexOf(lot.openerId);
  for (let step = 1; step < order.length; step++) {
    const id = order[(start + step) % order.length]!;
    if (players[id]!.lineup.length < LINEUP_SIZE && !lot.skipped.includes(id)) return id;
  }
  return undefined;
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
  const lineup = auction.getPlayer(state, playerId)?.lineup ?? [];
  return [...lineup].sort(compareBilling);
}

/**
 * The festival poster's billing order, for `Array.prototype.sort`: by tier
 * (headliners first), then by price paid, highest first. For lineups that
 * don't come from a `DraftState`, like the saved picks of a finished draft.
 */
export function compareBilling(
  a: Pick<LineupEntry, "tier" | "price">,
  b: Pick<LineupEntry, "tier" | "price">,
): number {
  return a.tier - b.tier || b.price - a.price;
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

/** Each artist's tier, 1 for the headliners, as `splitTiers` splits the pool. */
export function tierById(pool: readonly PoolArtist[]): Map<string, number> {
  return new Map(splitTiers(pool).flatMap((ids, i) => ids.map((id) => [id, i + 1] as const)));
}

function skipRejection(state: DraftState, playerId: PlayerId): RejectionReason | undefined {
  const reason = auction.skipRejection(state, playerId);
  if (reason) return reason;
  // Discarding the last artist would leave nothing to fill the lineups with.
  if (!openerAfterSkip(state) && state.pool.every((tier) => tier.length === 0)) {
    return "last_artist";
  }
  if (state.players[playerId]!.skipsLeft <= 0) return "no_skips_left";
  return undefined;
}

/**
 * The opener passes on opening: the next player who hasn't skipped opens instead,
 * with a fresh opening countdown. If everyone has skipped, nobody wants the
 * artist: they're dropped from the draft, and the break before the next lot
 * starts. The draft order moves on from the lot's first opener either way.
 */
function skip(
  state: DraftState,
  playerId: PlayerId,
  now: number,
  events: GameEvent[],
): ApplyResult {
  const reason = skipRejection(state, playerId);
  if (reason) return { ok: false, reason };
  const lot = state.lot!; // the checks reject when there's no lot
  const player = state.players[playerId]!;
  const players = { ...state.players, [playerId]: { ...player, skipsLeft: player.skipsLeft - 1 } };
  state = { ...state, players };
  const openerId = openerAfterSkip(state);
  if (!openerId) {
    events.push({ type: "lotDiscarded", playerId, artistId: lot.artistId });
    return { ok: true, state: afterLot({ ...state, lot: null }, now, events), events };
  }
  const deadline = now + state.settings.openTimeoutMs;
  events.push({ type: "skipped", playerId, openerId, deadline });
  const next: Lot = { ...lot, openerId, skipped: [...lot.skipped, playerId], deadline };
  return {
    ok: true,
    state: { ...state, lot: { ...next, offerField: auction.minOpening(state, next) } },
    events,
  };
}

/**
 * After a restart: moves the current deadline (the lot's countdown, or the end of
 * the break) to at least `graceMs` from now. A later deadline stays as it is.
 * Nothing that was due is resolved, so nothing is awarded while players catch up.
 */
function resume(state: DraftState, graceMs: number, now: number): ApplyResult {
  if (!Number.isSafeInteger(graceMs) || graceMs < 0) return { ok: false, reason: "invalid_amount" };
  const earliest = now + graceMs;
  if (state.lot) {
    const deadline = Math.max(state.lot.deadline, earliest);
    return {
      ok: true,
      state: { ...state, lot: { ...state.lot, deadline } },
      events: [{ type: "resumed", deadline }],
    };
  }
  if (state.nextLotAt !== null) {
    const nextLotAt = Math.max(state.nextLotAt, earliest);
    return {
      ok: true,
      state: { ...state, nextLotAt },
      events: [{ type: "resumed", deadline: nextLotAt }],
    };
  }
  // A complete draft has nothing to wait for.
  return { ok: true, state, events: [] };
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

/** After a lot is won or discarded at `at`: the draft ends, or the break before the next lot starts. */
function afterLot(state: DraftState, at: number, events: GameEvent[]): DraftState {
  if (Object.values(state.players).every((p) => p.lineup.length >= LINEUP_SIZE)) {
    events.push({ type: "draftCompleted" });
    return { ...state, phase: "complete", nextLotAt: null };
  }
  return { ...state, nextLotAt: at + state.settings.lotBreakMs };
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
 * The tier for `(fewest artists any player has) + 1`, counted from the end of
 * the bill the room starts from, or the nearest tier after it in that direction
 * that still has artists. So the draft stays in a tier until everyone has caught
 * up, and moves on when a tier runs out. If every tier after it has run out too,
 * the nearest one before it.
 */
function nextTierIndex(state: DraftState): number {
  const fewest = Math.min(...Object.values(state.players).map((p) => p.lineup.length));
  const step = Math.min(fewest, TIER_COUNT - 1);
  const tiers = state.pool.map((_, i) => i);
  // Tier indexes in the order the draft visits them.
  const visits = state.settings.tierOrder === "topDown" ? tiers : [...tiers].reverse();
  const nearest = [...visits.slice(step), ...visits.slice(0, step).reverse()];
  const index = nearest.find((i) => state.pool[i]!.length > 0);
  // The pool depth check leaves more artists than lots.
  if (index === undefined) throw new Error("The pool ran out of artists before the draft ended");
  return index;
}

/** The next player in the draft order, after the last opener, whose lineup isn't full. */
function nextOpener(state: DraftState): number {
  const { order, openerIndex } = state;
  for (let step = 1; step <= order.length; step++) {
    const index = (openerIndex + step) % order.length;
    if (state.players[order[index]!]!.lineup.length < LINEUP_SIZE) return index;
  }
  // The draft completes once every lineup is full.
  throw new Error("Every lineup is full, but the draft isn't complete");
}

function readSettings(input: NonNullable<DraftOptions["settings"]>) {
  const budget = read(input.budget, AUCTION_SETTINGS.budget);
  const openTimeoutMs = read(input.openTimeoutMs, ms(AUCTION_SETTINGS.openTimeoutSec));
  const bidTimeoutMs = read(input.bidTimeoutMs, ms(AUCTION_SETTINGS.bidTimeoutSec));
  const skipsPerPlayer = read(input.skipsPerPlayer, AUCTION_SETTINGS.skipsPerPlayer);
  const lotBreakMs = read(input.lotBreakMs, {
    min: 0,
    max: MAX_LOT_BREAK_MS,
    default: LOT_BREAK_MS,
  });
  const tierOrder = input.tierOrder ?? DEFAULT_TIER_ORDER;
  if (
    budget === undefined ||
    openTimeoutMs === undefined ||
    bidTimeoutMs === undefined ||
    skipsPerPlayer === undefined ||
    lotBreakMs === undefined ||
    !TIER_ORDERS.includes(tierOrder)
  ) {
    return;
  }
  return { budget, openTimeoutMs, bidTimeoutMs, skipsPerPlayer, lotBreakMs, tierOrder };
}

type Range = { min: number; max: number; default: number };

/** The value, or the default if it's missing, or `undefined` if it's out of range. */
function read(value: number | undefined, range: Range) {
  value ??= range.default;
  return Number.isSafeInteger(value) && value >= range.min && value <= range.max
    ? value
    : undefined;
}

/** A range in seconds, in milliseconds. */
function ms(range: Range): Range {
  return { min: range.min * 1000, max: range.max * 1000, default: range.default * 1000 };
}

function hasDuplicates(values: readonly string[]) {
  return new Set(values).size !== values.length;
}

function isPermutation(order: readonly string[], ids: readonly string[]) {
  // `ids` has no duplicates, so this also rules out duplicates in `order`.
  return order.length === ids.length && ids.every((id) => order.includes(id));
}
