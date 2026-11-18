import type { ErrorCode } from "@draft/api";

/** Why the lineups can't be shown. */
export type ResultsError = Extract<
  ErrorCode,
  "room_not_found" | "draft_not_finished" | "not_a_player"
>;

export const RESULTS_ERROR_MESSAGES: Record<ResultsError, string> = {
  room_not_found: "There's no room with that code",
  draft_not_finished: "The lineups are ready once the draft ends",
  not_a_player: "Only the players in this room can see its lineups",
};
