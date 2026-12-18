import { shuffle } from "./random.ts";
import { MIN_PLAYERS } from "./rules.ts";
import type { PlayerId } from "./types.ts";

/** Two lineups are voted on head-to-head. Three or more are ranked. */
export type BallotFormat = "head_to_head" | "ranked";

/** Who's voting: a player in the room, or anyone else (the crowd). Every ballot counts the same. */
export type VoterKind = "player" | "crowd";

export function ballotFormat(lineupCount: number): BallotFormat {
  return lineupCount <= MIN_PLAYERS ? "head_to_head" : "ranked";
}

/** Every reason `checkBallot` can reject a ballot with. */
export const BALLOT_REJECTION_REASONS = [
  // A player picked their own lineup head-to-head.
  "own_lineup",
  // Lineups missing, repeated or unknown, or the wrong number of them for the format.
  "incomplete_ranking",
] as const;

export type BallotRejectionReason = (typeof BALLOT_REJECTION_REASONS)[number];

/**
 * The lineups a voter puts on their ballot. A head-to-head ballot picks one of
 * them, so a player's leaves out their own. A ranked ballot orders all of them,
 * a player's own included: its place scores nothing (see `tallyVotes`).
 */
export function ballotCandidates(lineupIds: readonly PlayerId[], voterId: PlayerId | null) {
  if (ballotFormat(lineupIds.length) === "ranked") return [...lineupIds];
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
  const ranked = ballotFormat(lineupIds.length) === "ranked";
  if (!ranked && voterId !== null && ranking.includes(voterId)) return "own_lineup";
  const candidates = new Set(ballotCandidates(lineupIds, voterId));
  const size = ranked ? candidates.size : 1;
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
  /** Best first, as `checkBallot` accepted it. */
  ranking: readonly PlayerId[];
  /** Who cast it. A player's own lineup on it scores nothing. */
  voter: PlayerId | null;
}

export interface Standing extends TallyLineup {
  /** Votes, for head-to-head. Points, for ranked. */
  score: number;
  /**
   * How many ballots put it in each place: `places[0]` is how many put it 1st.
   * One entry per lineup, since a crowd ballot ranks them all.
   */
  places: number[];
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

/**
 * Counts every ballot, the players' and the crowd's alike, into one result. A
 * head-to-head ballot is one vote for its pick. On a ranked ballot, 1st place
 * gets as many points as there are lineups, 2nd one fewer, and so on, so a place
 * is worth the same on every ballot. A player ranks their own lineup too, and
 * that place's points go to nobody: ranking yourself 1st gives the next lineup
 * the 2nd place's points. Entries that aren't lineups are ignored, so the ballots
 * should have passed `checkBallot`.
 *
 * The highest score wins. On a tie, the lineup that spent less wins, and
 * exactly equal spending shares the win. With no ballots, every lineup scores
 * 0, so spending alone decides.
 */
export function tallyVotes(lineups: readonly TallyLineup[], ballots: readonly TallyBallot[]): Pick {
  return pick(lineups, ballots);
}

/**
 * The order lineups are shown in while their players' names are hidden, and so
 * which one is "Lineup A". Shuffled, so it doesn't give away the draft order, but
 * the same every time for the same `seed` (the room) and lineups.
 */
export function anonymousOrder<T extends string>(seed: string, lineupIds: readonly T[]): T[] {
  // FNV-1a: any string into a generator state.
  let hash = 0x811c9dc5;
  for (const char of seed) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0;
  return shuffle(hash, [...lineupIds].sort())[0];
}

/** The name a lineup goes by while names are hidden: "Lineup A" for the first in `anonymousOrder`. */
export function anonymousLabel(index: number): string {
  return `Lineup ${String.fromCharCode(65 + index)}`;
}

/**
 * Whether a viewer sees the lineups with names hidden: while voting is open,
 * only the players see who drafted which, so outside voters judge the lineups,
 * not whose friend drafted them.
 */
export function hidesNames({ votingOpen, isPlayer }: { votingOpen: boolean; isPlayer: boolean }) {
  return votingOpen && !isPlayer;
}

/**
 * Lineups with names hidden: each player's name replaced by its `anonymousLabel`,
 * in `anonymousOrder`, and no color, which a voter who saw the lobby could tell
 * them apart by.
 */
export function anonymize<
  T extends { playerId: string; displayName: string; color: string | null },
>(roomId: string, lineups: readonly T[]): T[] {
  const order = anonymousOrder(
    roomId,
    lineups.map((lineup) => lineup.playerId),
  );
  return order.map((playerId, index) => ({
    ...lineups.find((lineup) => lineup.playerId === playerId)!,
    displayName: anonymousLabel(index),
    color: null,
  }));
}

function pick(lineups: readonly TallyLineup[], ballots: readonly TallyBallot[]): Pick {
  const ranked = ballotFormat(lineups.length) === "ranked";
  const scores = new Map(lineups.map((lineup) => [lineup.playerId, 0]));
  const places = new Map(
    lineups.map((lineup) => [lineup.playerId, Array<number>(lineups.length).fill(0)]),
  );
  for (const { ranking, voter } of ballots) {
    for (const [index, id] of ranking.entries()) {
      if (id === voter) continue;
      const score = scores.get(id);
      if (score === undefined) continue;
      scores.set(id, score + (ranked ? lineups.length - index : 1));
      places.get(id)![index]! += 1;
    }
  }
  const standings = lineups
    .map((lineup) => ({
      playerId: lineup.playerId,
      spent: lineup.spent,
      score: scores.get(lineup.playerId)!,
      places: places.get(lineup.playerId)!,
    }))
    .sort((a, b) => b.score - a.score || a.spent - b.spent);

  const top = standings[0];
  if (!top) return { ballots: ballots.length, standings, winners: [], tiebreak: "none" };
  const tied = standings.filter((standing) => standing.score === top.score);
  const winners = tied.filter((standing) => standing.spent === top.spent).map((s) => s.playerId);
  const tiebreak: Tiebreak = winners.length > 1 ? "shared" : tied.length > 1 ? "spend" : "none";
  return { ballots: ballots.length, standings, winners, tiebreak };
}
