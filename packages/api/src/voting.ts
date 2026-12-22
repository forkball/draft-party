import { MAX_PLAYERS, type BallotFormat, type Pick, type VoterKind } from "@draft/game";
import { z } from "zod";
import { LineupNameSchema, RoomSettingsSchema, type PlayerColor } from "./rooms.ts";

export type { BallotFormat, Pick, Standing, Tiebreak, VoterKind } from "@draft/game";

// --- Requests ---

/** `POST /api/rooms/:code/ballot`: player IDs, best lineup first, as many as `ballotSize`. */
export const SubmitBallotRequestSchema = z.strictObject({
  ranking: z.array(z.uuid()).min(1).max(MAX_PLAYERS),
});
export type SubmitBallotRequest = z.input<typeof SubmitBallotRequestSchema>;

/** `PATCH /api/rooms/:code/voting`: the owner changes who votes, or for how long. */
export const UpdateVotingRequestSchema = z.strictObject({
  audience: RoomSettingsSchema.shape.votingAudience.optional(),
  /** Counted from when the draft finished, not from now. */
  windowHours: RoomSettingsSchema.shape.votingWindowHours.optional(),
});
export type UpdateVotingRequest = z.input<typeof UpdateVotingRequestSchema>;

/**
 * `PATCH /api/rooms/:code/lineups/me`: a player names their lineup, or skips naming it with
 * `null`, while the players are naming theirs, before voting opens.
 */
export const NameLineupRequestSchema = z.strictObject({
  lineupName: LineupNameSchema.nullable(),
});
export type NameLineupRequest = z.input<typeof NameLineupRequestSchema>;

// --- Responses ---

/**
 * In a players-only vote, how long voting stays open once every player has
 * voted: nobody else can vote, so there's nothing to wait for. Shared so the
 * owner's settings can say so.
 */
export const ALL_VOTED_GRACE_SEC = 10;

export const HOUR_MS = 3_600_000;

/**
 * The shortest voting window, in whole hours, that hasn't already run out: it
 * counts from when voting opened, so one ending now or earlier has passed.
 * The API refuses a shorter one, and the share dialog won't offer it.
 */
export function shortestWindowHours(opensAt: number, now: number): number {
  return Math.max(1, Math.floor((now - opensAt) / HOUR_MS) + 1);
}

/** A room's vote: its format, who can vote, and when it ends. */
export interface VotingView {
  format: BallotFormat;
  audience: z.infer<typeof RoomSettingsSchema.shape.votingAudience>;
  /** Whether the room is listed on the home page (`public`) or reachable only by link or code. */
  visibility: z.infer<typeof RoomSettingsSchema.shape.visibility>;
  windowHours: number;
  /**
   * ISO 8601. When voting opens, which the window counts from. Until then the players name
   * their lineups, and no ballots are taken.
   */
  opensAt: string;
  /** The players are still naming their lineups: voting opens at `opensAt`. */
  naming: boolean;
  /** ISO 8601. When the window runs out, or ran out. */
  closesAt: string;
  /** The window ran out, or the owner closed voting early. Ballots are no longer taken. */
  closed: boolean;
}

/** A lineup on the ballot. */
export interface BallotLineup {
  playerId: string;
  /**
   * The player's name. While names are hidden (`anonymous`), the name the player gave
   * the lineup, or else a label like "Lineup A".
   */
  displayName: string;
  /** The player's color. `null` while names are hidden. */
  color: PlayerColor | null;
  /** The name the player gave their lineup, or `null` if they didn't. `null` while names are hidden, when `displayName` carries it. */
  lineupName: string | null;
}

/** `PATCH /api/rooms/:code/lineups/me`: the name as stored, normalized. */
export interface NameLineupResponse {
  lineupName: string | null;
}

/** A ballot as submitted. Ballots are final. */
export interface Ballot {
  /** Player IDs, best lineup first. */
  ranking: string[];
  /** ISO 8601. */
  createdAt: string;
}

/** `GET /api/rooms/:code/ballot`. */
export interface BallotResponse {
  /** The server's clock, in epoch milliseconds: `voting`'s times are in server time. */
  serverNow: number;
  voting: VotingView;
  /**
   * Players' names are hidden from you until voting closes, because you're not a player:
   * each lineup's `displayName` is its own name or a label like "Lineup A", and the
   * lineups come in label order.
   */
  anonymous: boolean;
  /** Every lineup, in draft order, or in label order when `anonymous`. */
  lineups: BallotLineup[];
  you: {
    /**
     * How you'd vote: as a player, or with the crowd. `null` when you can't, because
     * only the players vote. Without a token, it's what a new guest would get.
     */
    voterKind: VoterKind | null;
    /**
     * The player IDs you choose from: every lineup on a ranked ballot, your own
     * included, and every lineup but yours on the other formats. Empty when you can't vote.
     */
    candidates: string[];
    /** Your own lineup's player ID, when you play in this room. Its place on a ranked ballot scores nothing. */
    lineup: string | null;
    /**
     * Head-to-head only: your opponent, your one candidate, conceded to you. You
     * have nothing left to vote on, and see the live standings as if you'd voted.
     */
    opponentConceded: boolean;
    /** Your ballot, once you've voted. */
    ballot: Ballot | null;
    /**
     * This browser's guest was made when an account that plays in this room
     * signed out of it, so it can't vote with the crowd here (`voterKind` is
     * `null`). Signing back in votes as that player.
     */
    signedOutPlayer: boolean;
    /**
     * You're a player who abstained, and haven't voted since. You see the live
     * standings as if you'd voted, and can still vote while voting is open.
     */
    abstained: boolean;
  };
}

/** `GET /api/rooms/:code/votes`. */
export interface VotesResponse {
  /** Voting has closed, so the tallies won't change. */
  final: boolean;
  /** How many ballots are in, the players' and everyone else's. */
  ballots: number;
  /**
   * Every ballot counted together. While voting is open, only for anyone who's
   * voted, and players who've abstained or been conceded to. Once it closes, for everyone.
   */
  tally: Pick | null;
}

/**
 * A room of yours whose vote has ended, as `GET /api/me/results` lists it: the
 * last few that ended in the past week, most recent first.
 */
export interface FinishedRoomSummary {
  code: string;
  /** How many players drafted. */
  players: number;
  /** ISO 8601. When the window ran out, or the owner closed voting. */
  votingEndedAt: string;
  /** The winners' names, in draft order. More than one when they share the win. */
  winners: string[];
  /** You're one of the winners. */
  youWon: boolean;
}
