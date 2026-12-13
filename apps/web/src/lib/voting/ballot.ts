import type {
  Ballot,
  BallotFormat,
  BallotResponse,
  Pick,
  ResultsResponse,
  RoomView,
  UpdateVotingRequest,
  VotesResponse,
  VotingView,
} from "@draft/api";
import { plural, listOf, ordinal } from "../format.ts";
import type { VoteWatchHandlers } from "./watch.ts";

/** What the vote page talks to, for one room. Tests pass fakes. */
export interface VoteApi {
  ballot: () => Promise<BallotResponse>;
  votes: () => Promise<VotesResponse>;
  /** For `you.isOwner`, to show the owner's controls. */
  room: () => Promise<RoomView>;
  /** For rooms whose lineups the server couldn't load. */
  results: () => Promise<ResultsResponse>;
  submit: (ranking: string[]) => Promise<Ballot>;
  /** Players only. Not final: they can still vote afterwards. */
  abstain: () => Promise<void>;
  update: (patch: UpdateVotingRequest) => Promise<VotingView>;
  close: () => Promise<VotingView>;
  /**
   * Listens for other people's ballots and the owner's changes, as they happen.
   * Returns a function that stops. Without it, the page only polls.
   */
  watch?: (handlers: VoteWatchHandlers) => () => void;
}

/**
 * What a ranked position is worth, with `lineups` in the room: 1st as many points
 * as there are lineups, 2nd one fewer, and so on, on every ballot alike.
 */
export function pointsFor(index: number, lineups: number): number {
  return lineups - index;
}

/**
 * How a ranked ballot of `places` lineups scores in a room of `lineups`, in words:
 * "Your 1st choice gets 3 points, your 2nd 2 and your 3rd 1." A player's ballot
 * has one place fewer, without their own lineup. Past 3 places it stops listing them.
 */
export function pointsRule(places: number, lineups: number): string {
  if (places > 3) {
    const [first, second, last] = [0, 1, places - 1].map((i) => pointsFor(i, lineups));
    return `Your 1st choice gets ${first} points, your 2nd ${second}, and so on down to ${last}.`;
  }
  const rest = Array.from(
    { length: places - 1 },
    (_, i) => `your ${ordinal(i + 2)} ${pointsFor(i + 1, lineups)}`,
  );
  return `Your 1st choice gets ${pointsFor(0, lineups)} points, ${listOf(rest)}.`;
}

/** The number of ballots in, as voters read it: "1 vote", "4 votes". */
export function voteCount(ballots: number): string {
  return plural(ballots, "vote");
}

/** A score with its unit: votes for head-to-head, points for ranked. */
export function scoreLabel(score: number, format: BallotFormat): string {
  return plural(score, format === "head_to_head" ? "vote" : "point");
}

/** How long until `closesAt`, roughly: "3 hours", "12 minutes", "10 seconds". */
export function timeLeft(closesAt: string, now: number): string {
  const ms = Date.parse(closesAt) - now;
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return plural(seconds, "second");
  }
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return plural(hours, "hour");
  return plural(Math.floor(hours / 24), "day");
}

/**
 * Why the winners won, when the top score was tied: the lineup that spent
 * less, or a shared win. `null` when one lineup had the top score.
 */
export function tiebreakNote(pick: Pick): string | null {
  // The standings show who won and what the tied lineups spent, so no names here.
  if (pick.tiebreak === "spend") return "Tied at the top, so the lineup that spent less wins.";
  if (pick.tiebreak === "shared") {
    return "Tied at the top, and they spent the same, so they share the win.";
  }
  return null;
}

/** A copy of `items` with the one at `from` moved to `to`. */
export function move<T>(items: readonly T[], from: number, to: number): T[] {
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(to, next.length)), 0, item as T);
  return next;
}
