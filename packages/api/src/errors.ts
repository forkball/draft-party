/** Every error code the API sends, and its HTTP status. */
export const ERROR_STATUS = {
  validation_failed: 400,
  bad_request: 400,
  // 400 rather than 401: a 401 tells the web app its token was rejected.
  invalid_credentials: 400,
  unauthorized: 401,
  not_owner: 403,
  not_signed_in: 403,
  not_admin: 403,
  not_a_player: 403,
  not_found: 404,
  room_not_found: 404,
  artist_not_found: 404,
  suggestion_not_found: 404,
  room_locked: 409,
  room_full: 409,
  already_in_room: 409,
  too_many_players: 409,
  too_few_artists: 409,
  name_taken: 409,
  owner_cannot_leave: 409,
  username_taken: 409,
  email_taken: 409,
  artist_exists: 409,
  artist_changed: 409,
  already_in_tier: 409,
  same_genres: 409,
  catalog_too_small: 409,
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
  rate_limited: 429,
  internal_error: 500,
} as const;

export type ErrorCode = keyof typeof ERROR_STATUS;

/** The body of every error response. */
export interface ErrorBody {
  error: { code: ErrorCode; message: string };
}
