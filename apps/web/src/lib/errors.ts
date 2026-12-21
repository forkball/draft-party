import type { ErrorCode } from "@draft/api";
import { ApiError } from "./api/client.ts";
import { RoomSocketError } from "./live/errors.ts";

/**
 * What a player sees for each error code, from HTTP or the room server. A `Record`
 * over every code, so adding a code to `@draft/api` fails the typecheck here until
 * it has a message. The server's own `message` is for API callers, never shown.
 */
const MESSAGES: Record<ErrorCode, string> = {
  validation_failed: "Something in the form isn't right. Check it and try again.",
  bad_request: "Something in the form isn't right. Check it and try again.",
  invalid_credentials: "That username, email or password isn't right.",
  not_signed_in: "Sign in to do that.",
  not_admin: "Only admins can do that.",
  suggestion_not_found: "That submission doesn't exist anymore. Reload the page.",
  username_taken: "That username is taken. Pick another one.",
  email_taken: "There's already an account with that email. Sign in instead.",
  reset_link_expired:
    "That link has expired. Links work once, for an hour: ask for a new one and use the latest email.",
  unauthorized: "We couldn't confirm who you are. Reload the page and try again.",
  not_owner: "Only the room owner can do that.",
  not_found: "That doesn't exist.",
  room_not_found: "There's no room with that code. Check it and try again.",
  room_locked: "The draft has already started, so the lobby is closed.",
  room_full: "This room is full.",
  already_in_room:
    "You're already in an open room. Leave it, or wait for its draft to finish, before creating another.",
  too_many_players: "More players have already joined than that. Pick a bigger number.",
  too_few_artists:
    "There aren't enough artists in those genres and decades for that many players. Add a genre or a decade, or lower the player limit.",
  name_taken: "Someone in this room already has that name. Pick another one.",
  color_taken: "Someone in this room just took that color. Pick another one.",
  owner_cannot_leave: "As the room owner, you can't leave the room.",
  display_required: "This room is hosted from its shared display, so the display stays on.",
  artist_not_found: "That artist isn't in the catalog anymore. Reload the page and try again.",
  no_sample: "There's no sample of this artist.",
  artist_exists:
    "That artist is already in the catalog. Find them in the list to suggest a different tier.",
  artist_changed:
    "That artist has been changed again since. Undo the later change first, then try again.",
  already_in_tier: "That artist is already in that tier. Pick a different one.",
  same_genres: "That artist already has those genres. Change at least one.",
  catalog_too_small:
    "That would leave a tier with too few artists for a full room. Add artists to it first.",
  tier_required:
    "Last.fm doesn't know how popular they are, so their tier can't set itself. Pick one.",
  own_lineup: "You can't vote for your own lineup.",
  incomplete_ranking: "Rank every lineup on the ballot, each once.",
  not_eligible: "Only the players in this room can vote.",
  voting_not_open: "Voting opens when the draft ends.",
  already_voted: "You've already voted, and ballots are final.",
  already_abstained: "You've abstained, and that's final.",
  opponent_conceded: "Your opponent conceded, so there's nothing left to vote on.",
  voting_closed: "Voting has closed.",
  naming_open: "Voting opens once the players have named their festivals.",
  naming_closed: "Too late to name your festival: voting has opened.",
  window_passed: "That window has already run out. Pick a longer one, or end voting instead.",
  not_a_player: "Only the players in this room can see that.",
  draft_not_finished: "The lineups are ready once the draft ends.",
  draft_finished: "The draft has already finished, so the room can't be deleted.",
  rate_limited: "Too many tries. Wait a minute and try again.",
  internal_error: "Something went wrong on our side. Try again in a moment.",
  sample_unavailable: "The sample didn't load. Try again in a moment.",
  not_enough_players: "You need at least 2 players to start.",
  players_not_ready: "Everyone has to be ready before the draft can start.",
  pool_too_small: "There aren't enough artists in this room's genres for this many players.",
  draft_not_running: "This draft isn't running anymore.",
  display_off:
    "This room is drafting without a shared display. The owner can turn one on before the next draft.",
  server_error: "Something went wrong on our side. Try again in a moment.",
};

/** The sentence a player sees for an error code. */
export function codeMessage(code: ErrorCode): string {
  return MESSAGES[code];
}

const FALLBACK = "Something went wrong. Try again in a moment.";

/** A readable message for anything an API call or a room event can throw. */
export function errorMessage(error: unknown): string {
  if (error instanceof RoomSocketError) return codeMessage(error.code);
  if (!(error instanceof ApiError)) return FALLBACK;
  if (error.code === "network_error") return "Can't reach the server. Check your connection.";
  return MESSAGES[error.code as ErrorCode] ?? FALLBACK;
}
