import type { ErrorCode } from "@draft/api";
import { codeMessage } from "#lib/errors.ts";
import type { RejectionReason } from "@draft/game";
import type { DraftActionResult } from "../live/live-draft-events.ts";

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
  passed: "You passed on this artist.",
  skipped: "You skipped opening this artist, so you're out of it.",
  no_skips_left: "You've used all your skips, so you have to open.",
  last_artist: "Everyone else skipped, and there's no other artist left, so you have to open.",
  unknown_player: "You're not playing in this draft.",
  invalid_amount: "Enter a whole number of dollars.",
};

/**
 * What a player sees when the server refuses an action, where it differs from the
 * bid controls' reasons above or isn't an `@draft/api` code: by the time the server
 * answers, someone else may have got there first.
 */
const FAILURES: Record<Exclude<FailureCode, ErrorCode>, string> = {
  ...BID_REASONS,
  too_low: "Someone got there first: your bid isn't higher than the high bid anymore.",
  lot_closed: "Too late: the countdown already ran out.",
  wrong_phase: "Too late: the lot has already opened.",
  no_response: "The server didn't answer. Check your connection and try again.",
};

export function actionFailureMessage(code: FailureCode): string {
  return code in FAILURES
    ? FAILURES[code as keyof typeof FAILURES]
    : codeMessage(code as ErrorCode);
}
