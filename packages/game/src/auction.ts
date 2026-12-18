import { LINEUP_SIZE, MIN_OPENING } from "./rules.ts";
import type { Action, ApplyResult, GameEvent, GameState, Lot, Player, PlayerId } from "./types.ts";

// The rules for auctioning one lot. They're generic over the state, so a draft
// keeps its own fields through every step. `draft.ts` wraps them to run a whole
// draft, and `index.ts` exports only the draft's versions.

/** The actions one lot's auction handles on its own: all but `skip` and `resume`. */
export type LotAction = Exclude<Action, { type: "skip" } | { type: "resume" }>;

/** Puts an artist up for auction and starts the open countdown at `at`. */
export function startLot<S extends GameState>(
  state: S,
  lot: Pick<Lot, "artistId" | "tier" | "openerId">,
  at: number,
): S {
  const next: Lot = {
    ...lot,
    phase: "opening",
    offerField: 0,
    passed: [],
    skipped: [],
    deadline: at + state.settings.openTimeoutMs,
  };
  return { ...state, lot: { ...next, offerField: minOpening(state, next) } };
}

/**
 * The lowest opening offer the opener can make: `MIN_OPENING`, unless they
 * can't afford it, or nobody else could bid on the artist, so it's theirs to
 * claim for $0.
 */
export function minOpening(state: GameState, lot: Pick<Lot, "openerId" | "passed" | "skipped">) {
  const opener = getPlayer(state, lot.openerId);
  if (!opener || opener.budget < MIN_OPENING) return 0;
  return canOutbid(state, lot, lot.openerId, 0) ? MIN_OPENING : 0;
}

/**
 * Applies one action at time `now`. Deadlines that have passed are resolved
 * first, so a late bid is rejected even if no `tick` ran at the deadline.
 *
 * A rejection returns no state: the caller keeps the state it had, and the
 * next `tick` resolves any deadline that had passed.
 */
export function apply<S extends GameState>(
  state: S,
  action: LotAction,
  now: number,
): ApplyResult<S> {
  const events: GameEvent[] = [];
  state = resolveDeadlines(state, now, events);
  if (action.type === "tick") return { ok: true, state, events };
  return act(state, action, now, events);
}

/**
 * Applies a player's action to a state whose deadlines are already resolved up
 * to `now`. Skips aren't here: where the opening goes next depends on the draft
 * order and the pool, so `draft.ts` handles them. A pass that leaves nobody to
 * outbid the high bidder awards the lot at `now`, so the state comes back with no lot.
 */
export function act<S extends GameState>(
  state: S,
  action: Exclude<LotAction, { type: "tick" }>,
  now: number,
  events: GameEvent[],
): ApplyResult<S> {
  const { playerId } = action;
  const reason =
    action.type === "bid"
      ? bidRejection(state, playerId, action.amount)
      : action.type === "pass"
        ? passRejection(state, playerId)
        : offerRejection(state, playerId, action.amount);
  if (reason) return { ok: false, reason };
  const lot = state.lot!; // the checks reject when there's no lot

  switch (action.type) {
    case "setOffer":
      events.push({ type: "offerChanged", playerId, amount: action.amount });
      state = { ...state, lot: { ...lot, offerField: action.amount } };
      break;
    case "open":
      state = open(state, lot, action.amount, now, events);
      break;
    case "bid": {
      // Bids apply one at a time, in the order they arrive, so an equal bid
      // after the first is `too_low`: two bids never arrive at exactly the same time.
      const { amount } = action;
      const deadline = now + state.settings.bidTimeoutMs;
      events.push({ type: "bidAccepted", playerId, amount, deadline });
      const next = { ...lot, highBid: { playerId, amount }, deadline };
      state = { ...state, lot: next };
      if (!canOutbid(state, next, playerId, amount)) state = award(state, next, events);
      break;
    }
    case "pass": {
      const next = { ...lot, passed: [...lot.passed, playerId] };
      events.push({ type: "passed", playerId });
      state = { ...state, lot: next };
      const high = next.highBid!; // passing needs a high bid
      if (!canOutbid(state, next, high.playerId, high.amount)) state = award(state, next, events);
      break;
    }
  }
  return { ok: true, state, events };
}

/**
 * Whether anyone besides `holderId` could bid more than `amount`: they haven't
 * passed or skipped, their lineup has room, and they can afford it.
 */
function canOutbid(
  state: GameState,
  lot: Pick<Lot, "passed" | "skipped">,
  holderId: PlayerId,
  amount: number,
): boolean {
  return Object.entries(state.players).some(
    ([id, player]) =>
      id !== holderId &&
      !lot.passed.includes(id) &&
      !lot.skipped.includes(id) &&
      player.lineup.length < LINEUP_SIZE &&
      player.budget > amount,
  );
}

/** What `apply` would say to this bid at `now`, for the UI's bid button. */
export function canBid(state: GameState, playerId: PlayerId, amount: number, now: number) {
  return bidRejection(resolveDeadlines(state, now, []), playerId, amount) ?? "ok";
}

/** When the server should next `tick`, or `undefined` once the lot is awarded. */
export function nextDeadline(state: GameState): number | undefined {
  return state.lot?.deadline;
}

// Deadlines resolve at the deadline rather than at `now`, so the result is the
// same however late the timer fires.
function resolveDeadlines<S extends GameState>(state: S, now: number, events: GameEvent[]): S {
  while (state.lot && state.lot.deadline <= now) state = resolveDeadline(state, events);
  return state;
}

/** Ends the lot's current countdown, at its deadline: the lot opens, or it's awarded. */
export function resolveDeadline<S extends GameState>(state: S, events: GameEvent[]): S {
  const lot = state.lot!; // callers only resolve a lot that exists
  // `max` for a lot saved before the opening minimum, whose field may be lower.
  return lot.phase === "opening"
    ? open(state, lot, Math.max(lot.offerField, minOpening(state, lot)), lot.deadline, events)
    : award(state, lot, events);
}

function open<S extends GameState>(
  state: S,
  lot: Lot,
  amount: number,
  at: number,
  events: GameEvent[],
): S {
  const playerId = lot.openerId;
  const deadline = at + state.settings.bidTimeoutMs;
  events.push({ type: "opened", playerId, amount, deadline });
  const next: Lot = {
    ...lot,
    phase: "bidding",
    offerField: amount,
    highBid: { playerId, amount },
    deadline,
  };
  state = { ...state, lot: next };
  // Nobody left to outbid the opener, so there's nothing to wait for.
  return canOutbid(state, next, playerId, amount) ? state : award(state, next, events);
}

function award<S extends GameState>(state: S, lot: Lot, events: GameEvent[]): S {
  const { playerId, amount: price } = lot.highBid!; // set when the lot opened
  const winner = state.players[playerId]!; // bids are only accepted from players
  events.push({ type: "lotWon", playerId, artistId: lot.artistId, price });
  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: {
        ...winner,
        budget: winner.budget - price,
        lineup: [...winner.lineup, { artistId: lot.artistId, tier: lot.tier, price }],
      },
    },
    lot: null,
  };
}

function offerRejection(state: GameState, playerId: PlayerId, amount: number) {
  const { lot } = state;
  const player = getPlayer(state, playerId);
  if (!lot) return "lot_closed";
  if (!player) return "unknown_player";
  if (!Number.isSafeInteger(amount)) return "invalid_amount";
  if (playerId !== lot.openerId) return "not_opener";
  if (lot.phase !== "opening") return "wrong_phase";
  if (amount < minOpening(state, lot)) return "too_low";
  if (amount > player.budget) return "over_budget";
  return undefined;
}

export function bidRejection(state: GameState, playerId: PlayerId, amount: number) {
  const { lot } = state;
  const player = getPlayer(state, playerId);
  if (!lot) return "lot_closed";
  if (!player) return "unknown_player";
  if (!Number.isSafeInteger(amount)) return "invalid_amount";
  if (lot.phase !== "bidding" || !lot.highBid) return "wrong_phase";
  if (player.lineup.length >= LINEUP_SIZE) return "lineup_full";
  if (playerId === lot.highBid.playerId) return "already_high_bidder";
  if (lot.passed.includes(playerId)) return "passed";
  if (lot.skipped.includes(playerId)) return "skipped";
  if (amount <= lot.highBid.amount) return "too_low";
  if (amount > player.budget) return "over_budget";
  return undefined;
}

/** Why this player can't pass now. */
export function passRejection(state: GameState, playerId: PlayerId) {
  const { lot } = state;
  const player = getPlayer(state, playerId);
  if (!lot) return "lot_closed";
  if (!player) return "unknown_player";
  if (lot.phase !== "bidding" || !lot.highBid) return "wrong_phase";
  if (player.lineup.length >= LINEUP_SIZE) return "lineup_full";
  if (playerId === lot.highBid.playerId) return "already_high_bidder";
  if (lot.passed.includes(playerId)) return "passed";
  if (lot.skipped.includes(playerId)) return "skipped";
  return undefined;
}

/**
 * Why this player can't skip opening now. Only the opener can, before they
 * open. The draft adds its own check, since skipping depends on the pool.
 */
export function skipRejection(state: GameState, playerId: PlayerId) {
  const { lot } = state;
  const player = getPlayer(state, playerId);
  if (!lot) return "lot_closed";
  if (!player) return "unknown_player";
  if (playerId !== lot.openerId) return "not_opener";
  if (lot.phase !== "opening") return "wrong_phase";
  return undefined;
}

// `Object.hasOwn` keeps an ID like "constructor" from reading the prototype.
export function getPlayer<P extends Player>(
  state: { players: Record<PlayerId, P> },
  playerId: PlayerId,
): P | undefined {
  return Object.hasOwn(state.players, playerId) ? state.players[playerId] : undefined;
}
