import type { RejectionReason } from "./reasons.ts";
import type {
  Action,
  ApplyResult,
  Check,
  GameEvent,
  GameState,
  Lot,
  Player,
  PlayerId,
} from "./types.ts";

export interface NewLot {
  readonly artistId: string;
  readonly tier: number;
  readonly openerId: PlayerId;
}

/** Puts an artist up for auction. The open countdown starts now. */
export function startLot(state: GameState, lot: NewLot, now: number): GameState {
  return {
    ...state,
    lot: {
      ...lot,
      phase: "opening",
      offerField: 0,
      deadline: now + state.settings.openTimeoutMs,
    },
  };
}

/**
 * Applies one action at time `now`. Deadlines that have passed are resolved
 * first, so a late bid is rejected even if no `tick` ran at the deadline.
 *
 * A rejection returns no state: the caller keeps the state it had, and any
 * deadline that had passed is resolved by the next accepted action or `tick`.
 */
export function apply(state: GameState, action: Action, now: number): ApplyResult {
  const events: GameEvent[] = [];
  const current = resolveDeadlines(state, now, events);

  switch (action.type) {
    case "tick":
      return { ok: true, state: current, events };

    case "setOffer": {
      const check = checkOffer(current, action.playerId, action.amount);
      if (!check.ok) return check;
      events.push({ type: "offerChanged", playerId: action.playerId, amount: action.amount });
      const lot = current.lot as Lot;
      return {
        ok: true,
        state: { ...current, lot: { ...lot, offerField: action.amount } },
        events,
      };
    }

    case "open": {
      const check = checkOffer(current, action.playerId, action.amount);
      if (!check.ok) return check;
      return { ok: true, state: open(current, action.amount, now, events), events };
    }

    case "bid": {
      // Bids are checked against the state left by the previous action, so the
      // first bid at an amount takes the lead and an equal one after it is
      // `too_low`. The README's draft-order fallback for equal bids at exactly
      // the same time can't arise: actions are applied one at a time.
      const check = checkBid(current, action.playerId, action.amount);
      if (!check.ok) return check;
      const lot = current.lot as Lot;
      const deadline = now + current.settings.bidTimeoutMs;
      const highBid = { playerId: action.playerId, amount: action.amount };
      events.push({ type: "bidAccepted", ...highBid, deadline });
      return { ok: true, state: { ...current, lot: { ...lot, highBid, deadline } }, events };
    }
  }
}

/**
 * Whether `apply` would accept this bid, for the UI's bid button. Pass `now`
 * to also account for deadlines that have passed.
 */
export function canBid(state: GameState, playerId: PlayerId, amount: number, now?: number): Check {
  const current = now === undefined ? state : resolveDeadlines(state, now, []);
  return checkBid(current, playerId, amount);
}

/** When the room server should next `tick`, or `undefined` if nothing is pending. */
export function nextDeadline(state: GameState): number | undefined {
  return state.lot?.deadline;
}

function resolveDeadlines(state: GameState, now: number, events: GameEvent[]): GameState {
  let current = state;
  while (current.lot && current.lot.deadline <= now) {
    // Resolving at the deadline rather than at `now` keeps the result the same
    // however late the timer fires.
    const { phase, offerField, deadline } = current.lot;
    current =
      phase === "opening" ? open(current, offerField, deadline, events) : award(current, events);
  }
  return current;
}

function open(state: GameState, amount: number, at: number, events: GameEvent[]): GameState {
  const lot = state.lot as Lot;
  const deadline = at + state.settings.bidTimeoutMs;
  events.push({ type: "opened", playerId: lot.openerId, amount, deadline });
  return {
    ...state,
    lot: {
      ...lot,
      phase: "bidding",
      offerField: amount,
      highBid: { playerId: lot.openerId, amount },
      deadline,
    },
  };
}

function award(state: GameState, events: GameEvent[]): GameState {
  const lot = state.lot as Lot;
  if (!lot.highBid) throw new Error("A lot in bidding always has a high bid");
  const { playerId, amount: price } = lot.highBid;
  const winner = getPlayer(state, playerId);
  if (!winner) throw new Error(`High bidder ${playerId} is not a player`);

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

function checkOffer(state: GameState, playerId: PlayerId, amount: number): Check {
  const { lot } = state;
  if (!lot) return reject("lot_closed");
  const player = getPlayer(state, playerId);
  if (!player) return reject("unknown_player");
  if (!Number.isSafeInteger(amount)) return reject("invalid_amount");
  if (playerId !== lot.openerId) return reject("not_opener");
  if (lot.phase !== "opening") return reject("wrong_phase");
  if (amount < 0) return reject("too_low");
  if (amount > player.budget) return reject("over_budget");
  return { ok: true };
}

function checkBid(state: GameState, playerId: PlayerId, amount: number): Check {
  const { lot } = state;
  if (!lot) return reject("lot_closed");
  const player = getPlayer(state, playerId);
  if (!player) return reject("unknown_player");
  if (!Number.isSafeInteger(amount)) return reject("invalid_amount");
  if (lot.phase !== "bidding" || !lot.highBid) return reject("wrong_phase");
  if (player.lineup.length >= state.settings.lineupSize) return reject("lineup_full");
  if (lot.highBid.playerId === playerId) return reject("already_high_bidder");
  if (amount < lot.highBid.amount + 1) return reject("too_low");
  if (amount > player.budget) return reject("over_budget");
  return { ok: true };
}

// `Object.hasOwn` keeps IDs like "constructor" from reading the prototype.
function getPlayer(state: GameState, playerId: PlayerId): Player | undefined {
  return Object.hasOwn(state.players, playerId) ? state.players[playerId] : undefined;
}

function reject(reason: RejectionReason): Check {
  return { ok: false, reason };
}
