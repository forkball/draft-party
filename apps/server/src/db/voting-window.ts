import type { RoomStatus } from "@draft/api";

/**
 * When a room's vote ends, as the database's `voting_ended_at(rooms)` function
 * works it out. That function is the one definition of the rule, so read it
 * from a query rather than computing it from the room's columns here.
 */
export interface VotingWindow {
  status: string;
  voting_ended_at: Date | null;
}

/**
 * Whether voting has ended: the owner closed it, or the window ran out. Computed
 * when checked, so nothing needs to run when the window ends.
 */
export function isVotingClosed(room: VotingWindow, now: number): boolean {
  return room.voting_ended_at !== null && room.voting_ended_at.getTime() <= now;
}

/** The room's status as players see it: a vote whose window ran out is `closed`. */
export function roomStatus(room: VotingWindow, now: number): RoomStatus {
  if (room.status === "voting" && isVotingClosed(room, now)) return "closed";
  return room.status as RoomStatus;
}
