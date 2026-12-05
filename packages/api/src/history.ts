import type { RoomSettings, RoomStatus } from "./rooms.ts";

/** Where your lineup finished in the vote, once it has ended. */
export interface PickOutcome {
  /**
   * 1 for the win. Lineups are ranked by score, then by who spent less, so lineups level on
   * both share a place, and the one after them counts them all (1, 1, 3).
   */
  place: number;
  /** Another lineup shares your place. */
  tied: boolean;
}

/** A room you drafted in, as your history lists it. */
export interface HistoryRoom {
  code: string;
  /** Whether the room was listed as an open lobby, or only reachable by its link or code. */
  visibility: RoomSettings["visibility"];
  /** The genres the room drafted from: empty when it drafted from the whole catalog. */
  genres: RoomSettings["genres"];
  /** The decades the room drafted from: empty when it drafted from any decade. */
  decades: RoomSettings["decades"];
  /** ISO 8601. When the draft finished. */
  draftedAt: string;
  /** `voting` while the vote is open, `closed` once it has ended. */
  status: RoomStatus;
  /** Everyone who drafted, you included, in draft order. */
  players: string[];
  /** Your name in this room. */
  displayName: string;
  /** Null until the vote ends. */
  result: PickOutcome | null;
}

/** `GET /api/me/history`: every room a signed-in player drafted in, newest first. */
export interface HistoryResponse {
  totals: {
    /** Finished drafts, whether or not their vote has ended. */
    drafts: number;
    /** Rooms where you won or shared the win: place 1. */
    wins: number;
  };
  rooms: HistoryRoom[];
}
