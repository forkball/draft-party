/** A room as it appears in a list. The room API (#10) will provide this type. */
export interface RoomSummary {
  code: string;
  status: "lobby" | "drafting" | "voting" | "closed";
  players: number;
  maxPlayers: number;
  /** Only in "your rooms". */
  isOwner?: boolean;
}

export const STATUS_LABELS: Record<RoomSummary["status"], string> = {
  lobby: "In the lobby",
  drafting: "Drafting",
  voting: "Voting",
  closed: "Finished",
};
