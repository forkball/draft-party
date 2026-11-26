import type { RoomSettings, RoomStatus } from "./rooms.ts";

/** How the players' pick went, once the vote has ended. */
export interface PickOutcome {
  /** The winners' names, in draft order. More than one when they share the win. */
  winners: string[];
  /** You're one of the winners, alone or sharing the win. */
  youWon: boolean;
}

/** A room you drafted in, as your history lists it. */
export interface HistoryRoom {
  code: string;
  /** Whether the room was listed as an open lobby, or only reachable by its link or code. */
  visibility: RoomSettings["visibility"];
  /** The genres the room drafted from: empty when it drafted from the whole catalog. */
  genres: RoomSettings["genres"];
  /** ISO 8601. When the draft finished. */
  draftedAt: string;
  /** `voting` while the vote is open, `closed` once it has ended. */
  status: RoomStatus;
  /** Everyone who drafted, you included, in draft order. */
  players: string[];
  /** Your name in this room. */
  displayName: string;
  /** Null until the vote ends. */
  playersPick: PickOutcome | null;
}

/** `GET /api/me/history`: every room a signed-in player drafted in, newest first. */
export interface HistoryResponse {
  totals: {
    /** Finished drafts, whether or not their vote has ended. */
    drafts: number;
    /** Rooms where you won or shared the players' pick. */
    wins: number;
  };
  rooms: HistoryRoom[];
}
