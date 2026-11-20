import type { SocketErrorCode } from "@draft/api";
import type { RejectionReason } from "@draft/game";
import type { DraftActionResult } from "./live-draft-events.ts";

type FailureCode = Extract<DraftActionResult, { ok: false }>["code"];

/** Why a bid can't be made, shown next to the bid controls. Every reason `canBid` can give. */
export const BID_REASONS: Record<RejectionReason, string> = {
  not_opener: "Only the opener can do that.",
  wrong_phase: "Bidding starts after the opening offer.",
  too_low: "A bid has to beat the high bid by at least $1.",
  over_budget: "That's more than you have left.",
  already_high_bidder: "You hold the high bid.",
  lineup_full: "Your lineup is full.",
  lot_closed: "Bidding on this artist is over.",
  passed: "You passed. You can bid again once someone else does.",
  folded: "You folded on this artist.",
  skip_limit: "The last two artists were skipped by everyone, so this one can't be skipped.",
  last_artist: "Everyone else skipped, and there's no other artist left, so you have to open.",
  unknown_player: "You're not playing in this draft.",
  invalid_amount: "Enter a whole number of dollars.",
};

/**
 * What a player sees when the server refuses an action. A `Record` over every
 * code, so a new one fails the typecheck until it has a message.
 */
const FAILURES: Record<FailureCode, string> = {
  ...BID_REASONS,
  too_low: "Someone got there first: your bid isn't higher than the high bid anymore.",
  lot_closed: "Too late: the countdown already ran out.",
  wrong_phase: "Too late: the lot has already opened.",
  validation_failed: "That amount wasn't accepted. Enter a whole number of dollars.",
  room_not_found: "This room doesn't exist anymore.",
  not_a_player: "You're not playing in this draft.",
  not_owner: "Only the room owner can do that.",
  room_locked: "The draft has already started.",
  not_enough_players: "You need at least 2 players to start.",
  players_not_ready: "Everyone has to be ready before the draft can start.",
  pool_too_small: "There aren't enough artists for this many players.",
  draft_not_running: "This draft isn't running anymore.",
  internal_error: "Something went wrong on our side. Try again.",
  server_error: "Something went wrong on our side. Try again.",
  no_response: "The server didn't answer. Check your connection and try again.",
};

export function actionFailureMessage(code: FailureCode): string {
  return FAILURES[code];
}

/** What a player sees when the room server refuses to connect them, or a room event. */
export function socketErrorMessage(code: SocketErrorCode | "unauthorized"): string {
  if (code === "unauthorized")
    return "We couldn't confirm who you are. Reload the page and try again.";
  return FAILURES[code];
}
