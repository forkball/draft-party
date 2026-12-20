import type { ErrorCode } from "@draft/api";

/** Why the lineups can't be shown, or a lineup can't be named. */
export type ResultsError = Extract<
  ErrorCode,
  "room_not_found" | "draft_not_finished" | "not_a_player" | "naming_closed"
>;
