import { ERROR_STATUS, type ErrorBody, type ErrorCode } from "@draft/api";
import type { FastifyReply } from "fastify";

/**
 * The `message` of each error response, for API callers and anyone reading a response by hand.
 * Players never see these: the web app has its own text for every code.
 */
export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  validation_failed: "The request isn't valid",
  bad_request: "The request couldn't be read",
  invalid_credentials: "Wrong username, email or password",
  unauthorized: "A valid guest token is required",
  reset_link_expired: "That reset link is used, expired or unknown",
  not_owner: "Only the room owner can do that",
  not_signed_in: "Sign in to do that",
  not_admin: "Only admins can do that",
  not_a_player: "Only the players in this room can do that",
  not_found: "Not found",
  room_not_found: "There's no room with that code",
  artist_not_found: "There's no artist with that id in the catalog",
  no_sample: "There's no sample of that artist",
  suggestion_not_found: "There's no submission with that id",
  room_locked: "The draft has started, so the lobby is closed",
  room_full: "The room is full",
  already_in_room: "You're already in a room that's in the lobby or drafting",
  too_many_players: "More players have already joined than that",
  too_few_artists: "There aren't enough artists in those genres and decades for that many players",
  name_taken: "Someone in the room already has that name",
  color_taken: "Someone in the room already has that color",
  owner_cannot_leave: "The room owner can't leave the room",
  display_required: "The room is hosted from its shared display, so the display stays on",
  username_taken: "That username is already taken",
  email_taken: "An account with that email already exists",
  artist_exists: "That artist is already in the catalog",
  artist_changed: "That artist has been changed since. Undo the later change first",
  already_in_tier: "That artist is already in that tier",
  same_genres: "That artist already has those genres",
  catalog_too_small: "That would leave a tier with too few artists for a full room",
  tier_required: "Last.fm doesn't know how popular they are, so pick a tier",
  own_lineup: "You can't vote for your own lineup",
  incomplete_ranking: "Rank every lineup on the ballot, each once",
  not_eligible: "Only the players in this room can vote",
  voting_not_open: "Voting opens when the draft ends",
  draft_not_finished: "The lineups are ready once the draft ends",
  draft_finished: "The draft has finished, so the room can't be deleted",
  already_voted: "You've already voted, and ballots are final",
  already_abstained: "You've abstained, and that's final",
  opponent_conceded: "Your opponent conceded, so there's nothing left to vote on",
  voting_closed: "Voting has closed",
  naming_open: "Voting opens once the players have named their lineups",
  naming_closed: "Naming is over: voting has opened",
  window_passed: "That window has already run out",
  rate_limited: "Too many requests. Try again shortly.",
  internal_error: "Something went wrong",
  sample_unavailable: "The music service didn't answer, so there's no sample right now",
  not_enough_players: "The draft needs more players",
  players_not_ready: "Every player has to be ready",
  pool_too_small: "A tier has too few artists for this many players",
  draft_not_running: "The room has no draft running",
  display_off: "The room is drafting without a shared display",
  server_error: "Saving that failed, so nothing changed",
};

export function errorBody(code: ErrorCode, message = ERROR_MESSAGES[code]): ErrorBody {
  return { error: { code, message } };
}

/**
 * Replies with the error's HTTP status and the standard error body. Pass `message` only when it
 * says more than the code's own, like which field failed validation.
 */
export function sendError(reply: FastifyReply, code: ErrorCode, message?: string) {
  return reply.code(ERROR_STATUS[code]).send(errorBody(code, message));
}

/**
 * An error a handler throws to reply with `code` and `message`, so a check can end the request
 * from inside a helper. The app's error handler sends it.
 */
export class HttpError extends Error {
  constructor(
    readonly code: ErrorCode,
    message = ERROR_MESSAGES[code],
  ) {
    super(message);
  }
}

/**
 * Makes a function that replies with a service's errors when some aren't codes of their own, such
 * as a check the request schemas can't make, which is still `validation_failed`. Those errors need
 * a `detail`, because the code alone doesn't say what was wrong.
 */
export function errorSender<E extends string>(
  codes: Record<E, ErrorCode>,
  details: Partial<Record<E, string>>,
) {
  return (reply: FastifyReply, error: E) => sendError(reply, codes[error], details[error]);
}
