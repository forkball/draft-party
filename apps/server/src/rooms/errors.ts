import type { ErrorCode, SocketErrorCode } from "@draft/api";

/** A lobby rule that was broken. Each transport turns these into its own error responses. */
export type RoomError = Extract<
  ErrorCode,
  | "room_not_found"
  | "room_locked"
  | "room_full"
  | "already_in_room"
  | "too_many_players"
  | "too_few_artists"
  | "name_taken"
  | "color_taken"
  | "not_owner"
  | "owner_cannot_leave"
  | "display_required"
  | "draft_finished"
  | "not_a_player"
>;

/** Why the draft couldn't start. Only the room server starts drafts, so these are socket codes. */
export type StartDraftError = Extract<
  SocketErrorCode,
  | "room_not_found"
  | "not_owner"
  | "room_locked"
  | "not_enough_players"
  | "players_not_ready"
  | "pool_too_small"
>;
