import type { RoomSummary } from "@draft/api";

export type { RoomSummary };

export const STATUS_LABELS: Record<RoomSummary["status"], string> = {
  lobby: "In the lobby",
  drafting: "Drafting",
  voting: "Voting",
  closed: "Finished",
};
