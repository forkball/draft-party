import { MIN_PLAYERS } from "./rules.ts";
import type { PlayerId } from "./types.ts";

/** Two lineups are voted on head-to-head. Three or more are ranked. */
export type BallotFormat = "head_to_head" | "ranked";

/** Players vote in the players' pick. Everyone else votes in the crowd pick. */
export type VoterKind = "player" | "crowd";

export function ballotFormat(lineupCount: number): BallotFormat {
  return lineupCount <= MIN_PLAYERS ? "head_to_head" : "ranked";
}

/** Every reason `checkBallot` can reject a ballot with. */
export const BALLOT_REJECTION_REASONS = [
  // A player put their own lineup on their ballot.
  "own_lineup",
  // Lineups missing, repeated or unknown, or the wrong number of them for the format.
  "incomplete_ranking",
] as const;

export type BallotRejectionReason = (typeof BALLOT_REJECTION_REASONS)[number];

/**
 * The lineups a voter puts on their ballot. Players never get their own. A
 * head-to-head ballot picks one of them, and a ranked ballot orders all of them.
 */
export function ballotCandidates(lineupIds: readonly PlayerId[], voterId: PlayerId | null) {
  return lineupIds.filter((id) => id !== voterId);
}

/**
 * Whether `ranking` is a valid ballot, best lineup first. `voterId` is the
 * player voting, or `null` for a crowd voter. Head-to-head ballots have one
 * entry: the pick.
 */
export function checkBallot(
  lineupIds: readonly PlayerId[],
  voterId: PlayerId | null,
  ranking: readonly PlayerId[],
): "ok" | BallotRejectionReason {
  if (voterId !== null && ranking.includes(voterId)) return "own_lineup";
  const candidates = new Set(ballotCandidates(lineupIds, voterId));
  const size = ballotFormat(lineupIds.length) === "head_to_head" ? 1 : candidates.size;
  const unique = new Set(ranking);
  if (ranking.length !== size || unique.size !== size) return "incomplete_ranking";
  if (ranking.some((id) => !candidates.has(id))) return "incomplete_ranking";
  return "ok";
}

export interface TallyLineup {
  playerId: PlayerId;
  /** What the lineup cost in the draft. The lineup that spent less wins a tie. */
  spent: number;
}

export interface TallyBallot {
  voterKind: VoterKind;
  /** Best first, as `checkBallot` accepted it. */
  ranking: readonly PlayerId[];
}

export interface Standing extends TallyLineup {
  /** Votes, for head-to-head. Points, for ranked. */
  score: number;
}

/** How the winners were decided when the top score was tied. */
export type Tiebreak =
  // One lineup had the top score.
  | "none"
  // Several did, and one of them spent less than the others.
  | "spend"
  // Several did, and spent the same: they share the win.
  | "shared";

export interface Pick {
  /** How many ballots it counts. */
  ballots: number;
  /** Best first: by score, then by who spent less. Lineups level on both keep the input order. */
  standings: Standing[];
  /** The lineups that win. More than one only when they share the win. */
  winners: PlayerId[];
  tiebreak: Tiebreak;
}

export interface Tally {
  /** From players' ballots only. */
  players: Pick;
  /** From everyone else's. */
  crowd: Pick;
}

/**
 * Counts the ballots into the players' pick and the crowd pick. A head-to-head
 * ballot is one vote for its pick. On a ranked ballot, last place gets 1 point,
 * the next one up 2, and so on. Entries that aren't lineups are ignored, so the
 * ballots should have passed `checkBallot`.
 *
 * The highest score wins. On a tie, the lineup that spent less wins, and
 * exactly equal spending shares the win. With no ballots, every lineup scores
 * 0, so spending alone decides.
 */
export function tallyVotes(
  lineups: readonly TallyLineup[],
  ballots: readonly TallyBallot[],
): Tally {
  return {
    players: pick(
      lineups,
      ballots.filter((ballot) => ballot.voterKind === "player"),
    ),
    crowd: pick(
      lineups,
      ballots.filter((ballot) => ballot.voterKind === "crowd"),
    ),
  };
}

function pick(lineups: readonly TallyLineup[], ballots: readonly TallyBallot[]): Pick {
  const scores = new Map(lineups.map((lineup) => [lineup.playerId, 0]));
  for (const { ranking } of ballots) {
    for (const [index, id] of ranking.entries()) {
      const score = scores.get(id);
      if (score !== undefined) scores.set(id, score + ranking.length - index);
    }
  }
  const standings = lineups
    .map((lineup) => ({
      playerId: lineup.playerId,
      spent: lineup.spent,
      score: scores.get(lineup.playerId)!,
    }))
    .sort((a, b) => b.score - a.score || a.spent - b.spent);

  const top = standings[0];
  if (!top) return { ballots: ballots.length, standings, winners: [], tiebreak: "none" };
  const tied = standings.filter((standing) => standing.score === top.score);
  const winners = tied.filter((standing) => standing.spent === top.spent).map((s) => s.playerId);
  const tiebreak: Tiebreak = winners.length > 1 ? "shared" : tied.length > 1 ? "spend" : "none";
  return { ballots: ballots.length, standings, winners, tiebreak };
}
