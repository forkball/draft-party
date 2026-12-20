import type { ErrorCode } from "@draft/api";

/** A voting rule that was broken. Routes turn these into error responses. */
export type VotingError = Extract<
  ErrorCode,
  | "room_not_found"
  | "voting_not_open"
  | "voting_closed"
  | "naming_open"
  | "window_passed"
  | "not_eligible"
  | "already_voted"
  | "already_abstained"
  | "opponent_conceded"
  | "own_lineup"
  | "incomplete_ranking"
  | "not_owner"
>;
