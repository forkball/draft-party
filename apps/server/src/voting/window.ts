import type { RoomStatus } from "@draft/api";

/** The columns that say whether a room's vote has ended. */
export interface VotingWindow {
  status: string;
  voting_closes_at?: Date | null;
  voting_closed_at?: Date | null;
}

/**
 * Whether voting has ended: the owner closed it, or the window ran out. Computed
 * when checked, so nothing needs to run when the window ends.
 */
export function isVotingClosed(room: VotingWindow, now: number): boolean {
  if (room.status === "closed" || room.voting_closed_at) return true;
  return room.voting_closes_at != null && room.voting_closes_at.getTime() <= now;
}

/** The room's status as players see it: a vote whose window ran out is `closed`. */
export function roomStatus(room: VotingWindow, now: number): RoomStatus {
  if (room.status === "voting" && isVotingClosed(room, now)) return "closed";
  return room.status as RoomStatus;
}
