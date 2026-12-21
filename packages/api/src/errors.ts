/**
 * Every error code the API sends, over HTTP or the room server's socket, and its HTTP status.
 * The socket's acknowledgements send a subset (`SOCKET_ERROR_CODES`, `DRAFT_ACTION_ERROR_CODES`).
 * The codes only the socket sends still have the status HTTP would use, so the list stays one
 * table that the web app can map to text in full.
 */
export const ERROR_STATUS = {
  validation_failed: 400,
  bad_request: 400,
  // 400 rather than 401: a 401 tells the web app its token was rejected.
  invalid_credentials: 400,
  unauthorized: 401,
  // A "Forgot your password?" link that's used, expired or was never sent.
  reset_link_expired: 410,
  not_owner: 403,
  not_signed_in: 403,
  not_admin: 403,
  not_a_player: 403,
  not_found: 404,
  room_not_found: 404,
  artist_not_found: 404,
  no_sample: 404,
  suggestion_not_found: 404,
  room_locked: 409,
  room_full: 409,
  already_in_room: 409,
  too_many_players: 409,
  too_few_artists: 409,
  name_taken: 409,
  color_taken: 409,
  owner_cannot_leave: 409,
  // A room hosted from its shared display needs that display.
  display_required: 409,
  username_taken: 409,
  email_taken: 409,
  artist_exists: 409,
  artist_changed: 409,
  already_in_tier: 409,
  same_genres: 409,
  catalog_too_small: 409,
  tier_required: 409,
  own_lineup: 400,
  incomplete_ranking: 400,
  not_eligible: 403,
  voting_not_open: 409,
  draft_not_finished: 409,
  draft_finished: 409,
  already_voted: 409,
  already_abstained: 409,
  opponent_conceded: 409,
  voting_closed: 409,
  naming_open: 409,
  naming_closed: 409,
  window_passed: 409,
  rate_limited: 429,
  internal_error: 500,
  // Where samples come from (Deezer or iTunes) didn't answer, so there's no sample right now.
  sample_unavailable: 502,
  // Only the socket sends these.
  not_enough_players: 409,
  players_not_ready: 409,
  pool_too_small: 409,
  draft_not_running: 409,
  display_off: 409,
  // Saving a draft action failed, so nothing changed.
  server_error: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

/** The body of every error response. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}
