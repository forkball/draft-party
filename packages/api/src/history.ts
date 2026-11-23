import type { ResultsEntry } from "./results.ts";
import type { RoomStatus } from "./rooms.ts";

/** How one of a room's picks went, once its vote has ended. */
export interface PickOutcome {
  /** The winners' names, in draft order. More than one when they share the win. */
  winners: string[];
  /** You're one of the winners, alone or sharing the win. */
  youWon: boolean;
}

/** A room you drafted in, as your history lists it. */
export interface HistoryRoom {
  code: string;
  /** ISO 8601. When the draft finished. */
  draftedAt: string;
  /** `voting` while the vote is open, `closed` once it has ended. */
  status: RoomStatus;
  /** Everyone who drafted, you included, in draft order. */
  players: string[];
  /** Your name in this room. */
  displayName: string;
  /** What your lineup cost. */
  spent: number;
  /** Your lineup, as it's billed on the poster. */
  lineup: ResultsEntry[];
  /** Null until the vote ends. */
  playersPick: PickOutcome | null;
  /** Null until the vote ends, and when nobody from the crowd voted. */
  crowdPick: PickOutcome | null;
}

/** `GET /api/me/history`: every room a signed-in player drafted in, newest first. */
export interface HistoryResponse {
  totals: {
    /** Finished drafts, whether or not their vote has ended. */
    drafts: number;
    /** Rooms whose players' pick you won, or shared. */
    playersPickWins: number;
    /** Rooms whose crowd pick you won, or shared. */
    crowdPickWins: number;
  };
  rooms: HistoryRoom[];
}
