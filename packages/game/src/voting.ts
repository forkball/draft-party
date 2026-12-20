import { shuffle } from "./random.ts";
import { MIN_PLAYERS, TOP_PICKS, TOP_PICKS_FROM } from "./rules.ts";
import type { PlayerId } from "./types.ts";

/**
 * Two lineups are voted on head-to-head. A few are ranked in full. From
 * `TOP_PICKS_FROM`, a voter names only their top `TOP_PICKS`. A room's format is
 * fixed when its draft ends, so changing these leaves earlier votes as they were.
 */
export type BallotFormat = "head_to_head" | "ranked" | "top_picks";

/** Who's voting: a player in the room, or anyone else (the crowd). Every ballot counts the same. */
export type VoterKind = "player" | "crowd";

export function ballotFormat(lineupCount: number): BallotFormat {
  if (lineupCount <= MIN_PLAYERS) return "head_to_head";
  return lineupCount < TOP_PICKS_FROM ? "ranked" : "top_picks";
}

/** How many lineups a ballot names, and so how many places it has. */
export function ballotSize(format: BallotFormat, lineupCount: number): number {
  if (format === "head_to_head") return 1;
  return format === "ranked" ? lineupCount : TOP_PICKS;
}

/**
 * What the place at `index` on a ballot is worth: a head-to-head pick is one vote.
 * A ranked 1st gets as many points as there are lineups, a top-picks 1st gets
 * `TOP_PICKS`, and each place after gets one fewer, on every ballot alike.
 */
export function placePoints(format: BallotFormat, index: number, lineupCount: number): number {
  if (format === "head_to_head") return 1;
  return ballotSize(format, lineupCount) - index;
}

/** Every reason `checkBallot` can reject a ballot with. */
export const BALLOT_REJECTION_REASONS = [
  // A player picked their own lineup head-to-head or among their top picks.
  "own_lineup",
  // Lineups missing, repeated or unknown, or the wrong number of them for the format.
  "incomplete_ranking",
] as const;

export type BallotRejectionReason = (typeof BALLOT_REJECTION_REASONS)[number];

/**
 * The lineups a voter chooses from. A ranked ballot orders all of them, a
 * player's own included: its place scores nothing (see `tallyVotes`). The other
 * formats pick from them, so a player's leaves out their own.
 */
export function ballotCandidates(
  format: BallotFormat,
  lineupIds: readonly PlayerId[],
  voterId: PlayerId | null,
) {
  if (format === "ranked") return [...lineupIds];
  return lineupIds.filter((id) => id !== voterId);
}

/**
 * Whether `ranking` is a valid ballot, best lineup first. `voterId` is the
 * player voting, or `null` for a crowd voter. Head-to-head ballots have one
 * entry: the pick.
 */
export function checkBallot(
  format: BallotFormat,
  lineupIds: readonly PlayerId[],
  voterId: PlayerId | null,
  ranking: readonly PlayerId[],
): "ok" | BallotRejectionReason {
  if (format !== "ranked" && voterId !== null && ranking.includes(voterId)) return "own_lineup";
  const candidates = new Set(ballotCandidates(format, lineupIds, voterId));
  const size = ballotSize(format, lineupIds.length);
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
  /** Votes, for head-to-head. Points, for the other formats. */
  score: number;
  /**
   * How many ballots put it in each place: `places[0]` is how many put it 1st.
   * One entry per place on a ballot (`ballotSize`).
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
 * Counts every ballot, the players' and the crowd's alike, into one result, each
 * place worth `placePoints`. A player ranks their own lineup too on a ranked
 * ballot, and that place's points go to nobody: ranking yourself 1st gives the
 * next lineup the 2nd place's points. Entries that aren't lineups are ignored, so
 * the ballots should have passed `checkBallot`.
 *
 * The highest score wins. On a tie, the lineup that spent less wins, and
 * exactly equal spending shares the win. With no ballots, every lineup scores
 * 0, so spending alone decides.
 */
export function tallyVotes(
  format: BallotFormat,
  lineups: readonly TallyLineup[],
  ballots: readonly TallyBallot[],
): Pick {
  return pick(format, lineups, ballots);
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
 * only the players see who drafted which, so outside voters judge the festivals,
 * not whose friend drafted them.
 */
export function hidesNames({ votingOpen, isPlayer }: { votingOpen: boolean; isPlayer: boolean }) {
  return votingOpen && !isPlayer;
}

/**
 * Lineups with names hidden, in `anonymousOrder`: each goes by the name its player gave
 * it, or else by an `anonymousLabel`, lettered among the unnamed ones. No color, which a
 * voter who saw the lobby could tell them apart by. `lineupName` becomes `null`, since
 * `displayName` carries it.
 */
export function anonymize<
  T extends {
    playerId: string;
    displayName: string;
    color: string | null;
    lineupName?: string | null;
  },
>(roomId: string, lineups: readonly T[]): T[] {
  const order = anonymousOrder(
    roomId,
    lineups.map((lineup) => lineup.playerId),
  );
  let unnamed = 0;
  return order.map((playerId) => {
    const lineup = lineups.find((candidate) => candidate.playerId === playerId)!;
    return {
      ...lineup,
      displayName: lineup.lineupName ?? anonymousLabel(unnamed++),
      color: null,
      ...(lineup.lineupName !== undefined && { lineupName: null }),
    };
  });
}

function pick(
  format: BallotFormat,
  lineups: readonly TallyLineup[],
  ballots: readonly TallyBallot[],
): Pick {
  const size = ballotSize(format, lineups.length);
  const scores = new Map(lineups.map((lineup) => [lineup.playerId, 0]));
  const places = new Map(lineups.map((lineup) => [lineup.playerId, Array<number>(size).fill(0)]));
  for (const { ranking, voter } of ballots) {
    for (const [index, id] of ranking.slice(0, size).entries()) {
      if (id === voter) continue;
      const score = scores.get(id);
      if (score === undefined) continue;
      scores.set(id, score + placePoints(format, index, lineups.length));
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
