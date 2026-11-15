import type { RejectionReason } from "./reasons.ts";
import { LINEUP_SIZE } from "./rules.ts";
import type { Action, ApplyResult, GameEvent, GameState, Lot, Player, PlayerId } from "./types.ts";

/** Puts an artist up for auction and starts the open countdown. */
export function startLot(
  state: GameState,
  lot: Pick<Lot, "artistId" | "tier" | "openerId">,
  now: number,
): GameState {
  return {
    ...state,
    lot: { ...lot, phase: "opening", offerField: 0, deadline: now + state.settings.openTimeoutMs },
  };
}

/**
 * Applies one action at time `now`. Deadlines that have passed are resolved
 * first, so a late bid is rejected even if no `tick` ran at the deadline.
 *
 * A rejection returns no state: the caller keeps the state it had, and the
 * next `tick` resolves any deadline that had passed.
 */
export function apply(state: GameState, action: Action, now: number): ApplyResult {
  const events: GameEvent[] = [];
  state = resolveDeadlines(state, now, events);
  if (action.type === "tick") return { ok: true, state, events };

  const { playerId, amount } = action;
  const reason =
    action.type === "bid"
      ? bidRejection(state, playerId, amount)
      : offerRejection(state, playerId, amount);
  if (reason) return { ok: false, reason };
  const lot = state.lot!; // the checks reject when there's no lot

  switch (action.type) {
    case "setOffer":
      events.push({ type: "offerChanged", playerId, amount });
      state = { ...state, lot: { ...lot, offerField: amount } };
      break;
    case "open":
      state = open(state, lot, amount, now, events);
      break;
    case "bid": {
      // Bids apply one at a time, in the order they arrive, so an equal bid
      // after the first is `too_low`. The README's draft-order tie-break, for
      // equal bids at exactly the same time, can't arise.
      const deadline = now + state.settings.bidTimeoutMs;
      events.push({ type: "bidAccepted", playerId, amount, deadline });
      state = { ...state, lot: { ...lot, highBid: { playerId, amount }, deadline } };
      break;
    }
  }
  return { ok: true, state, events };
}

/** What `apply` would say to this bid at `now`, for the UI's bid button. */
export function canBid(
  state: GameState,
  playerId: PlayerId,
  amount: number,
  now: number,
): "ok" | RejectionReason {
  return bidRejection(resolveDeadlines(state, now, []), playerId, amount) ?? "ok";
}

/** When the server should next `tick`, or `undefined` once the lot is awarded. */
export function nextDeadline(state: GameState): number | undefined {
  return state.lot?.deadline;
}

// Deadlines resolve at the deadline rather than at `now`, so the result is the
// same however late the timer fires.
function resolveDeadlines(state: GameState, now: number, events: GameEvent[]): GameState {
  while (state.lot && state.lot.deadline <= now) {
    const { lot } = state;
    state =
      lot.phase === "opening"
        ? open(state, lot, lot.offerField, lot.deadline, events)
        : award(state, lot, events);
  }
  return state;
}

function open(
  state: GameState,
  lot: Lot,
  amount: number,
  at: number,
  events: GameEvent[],
): GameState {
  const playerId = lot.openerId;
  const deadline = at + state.settings.bidTimeoutMs;
  events.push({ type: "opened", playerId, amount, deadline });
  return {
    ...state,
    lot: { ...lot, phase: "bidding", offerField: amount, highBid: { playerId, amount }, deadline },
  };
}

function award(state: GameState, lot: Lot, events: GameEvent[]): GameState {
  const { playerId, amount: price } = lot.highBid!; // set when the lot opened
  const winner = state.players[playerId]!; // bids are only accepted from players
  events.push({ type: "lotWon", playerId, artistId: lot.artistId, price });
  return {
    ...state,
    players: {
      ...state.players,
      [playerId]: {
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
  if (amount < 0) return "too_low";
  if (amount > player.budget) return "over_budget";
  return undefined;
}

function bidRejection(state: GameState, playerId: PlayerId, amount: number) {
  const { lot } = state;
  const player = getPlayer(state, playerId);
  if (!lot) return "lot_closed";
  if (!player) return "unknown_player";
  if (!Number.isSafeInteger(amount)) return "invalid_amount";
  if (lot.phase !== "bidding" || !lot.highBid) return "wrong_phase";
  if (player.lineup.length >= LINEUP_SIZE) return "lineup_full";
  if (playerId === lot.highBid.playerId) return "already_high_bidder";
  if (amount <= lot.highBid.amount) return "too_low";
  if (amount > player.budget) return "over_budget";
  return undefined;
}

// `Object.hasOwn` keeps an ID like "constructor" from reading the prototype.
function getPlayer(state: GameState, playerId: PlayerId): Player | undefined {
  return Object.hasOwn(state.players, playerId) ? state.players[playerId] : undefined;
}
