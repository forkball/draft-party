import type { ErrorCode } from "@draft/api";

/** A voting rule that was broken. Routes turn these into error responses. */
export type VotingError = Extract<
  ErrorCode,
  | "room_not_found"
  | "voting_not_open"
  | "voting_closed"
  | "not_eligible"
  | "already_voted"
  | "already_abstained"
  | "opponent_conceded"
  | "own_lineup"
  | "incomplete_ranking"
  | "not_owner"
>;

/** What voters are told. */
export const VOTING_ERROR_MESSAGES: Record<VotingError, string> = {
  room_not_found: "There's no room with that code",
  voting_not_open: "Voting opens when the draft ends",
  voting_closed: "Voting has closed",
  not_eligible: "Only the players in this room can vote",
  already_voted: "You've already voted, and ballots are final",
  already_abstained: "You've abstained, and that's final",
  opponent_conceded: "Your opponent conceded, so there's nothing left to vote on",
  own_lineup: "You can't vote for your own lineup",
  incomplete_ranking: "Rank every lineup on the ballot, each once",
  not_owner: "Only the room owner can do that",
};
