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
  | "not_owner"
  | "owner_cannot_leave"
  | "draft_finished"
  | "not_a_player"
>;

/** What players are told, the same over HTTP and the socket. */
export const ROOM_ERROR_MESSAGES: Record<RoomError, string> = {
  room_not_found: "There's no room with that code",
  room_locked: "The draft has started, so the lobby is closed",
  room_full: "The room is full",
  already_in_room: "You're already in a room that's in the lobby or drafting",
  too_many_players: "More players have already joined than that",
  too_few_artists: "There aren't enough artists in those genres for that many players",
  name_taken: "Someone in the room already has that name",
  not_owner: "Only the room owner can do that",
  owner_cannot_leave: "The room owner can't leave the room",
  draft_finished: "The draft has finished, so the room can't be deleted",
  not_a_player: "You're not in this room",
};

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
