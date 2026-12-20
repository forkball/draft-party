import type { PlayerColor, RoomSettings, RoomStatus } from "./rooms.ts";

/** An artist on a finished lineup. */
export interface ResultsEntry {
  artistId: string;
  name: string;
  /** 1 is the headliners. */
  tier: number;
  /** What the player paid, in dollars. */
  price: number;
}

/** One player's finished lineup. */
export interface PlayerResults {
  playerId: string;
  displayName: string;
  /** `null` while names are hidden (`anonymous`), so the color can't give the player away. */
  color: PlayerColor | null;
  /** The name the player gave their lineup, or `null` if they didn't. `null` while names are hidden, when `displayName` carries it. */
  lineupName: string | null;
  /** What the lineup cost. */
  spent: number;
  /** What's left of the budget. */
  remaining: number;
  /** As it's billed on the poster: by tier, then by price paid, highest first. */
  lineup: ResultsEntry[];
}

/** `GET /api/rooms/:code/results`: every lineup, once the draft has finished. */
export interface ResultsResponse {
  code: string;
  /** `voting`, or `closed` once voting has ended. */
  status: RoomStatus;
  /** Who can vote, and so who can see the lineups: only players in `players` rooms. */
  votingAudience: RoomSettings["votingAudience"];
  /** The genres the room drafted from: empty when it drafted from the whole catalog. */
  genres: RoomSettings["genres"];
  /** The decades the room drafted from: empty when it drafted from any decade. */
  decades: RoomSettings["decades"];
  /** Each player's budget. */
  budget: number;
  /**
   * Players' names are hidden from you until voting closes, because you're not a player:
   * each `displayName` is the lineup's own name or a label like "Lineup A", each
   * `color` is `null`, and the lineups come in label order.
   */
  anonymous: boolean;
  /** The players are still naming their lineups: the vote page keeps the lineups back until voting opens. */
  naming: boolean;
  /** In draft order, or in label order when `anonymous`. */
  players: PlayerResults[];
}
