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

const ordinalRules = new Intl.PluralRules("en", { type: "ordinal" });
const ordinalSuffixes: Record<string, string> = { one: "st", two: "nd", few: "rd", other: "th" };

/** 1 → "1st", 2 → "2nd", 3 → "3rd". */
export function ordinal(place: number): string {
  return `${place}${ordinalSuffixes[ordinalRules.select(place)]}`;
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
  const tail = rest.length > 1 ? `${rest.slice(0, -1).join(", ")} and ${rest.at(-1)}` : rest[0];
  return `Your 1st choice gets ${pointsFor(0, lineups)} points, ${tail}.`;
}

/** The number of ballots in, as voters read it: "1 vote", "4 votes". */
export function voteCount(ballots: number): string {
  return `${ballots} vote${ballots === 1 ? "" : "s"}`;
}

/** A score with its unit: votes for head-to-head, points for ranked. */
export function scoreLabel(score: number, format: BallotFormat): string {
  const unit = format === "head_to_head" ? "vote" : "point";
  return `${score} ${unit}${score === 1 ? "" : "s"}`;
}

/**
 * The shortest voting window, in whole hours, that hasn't already run out: it
 * counts from the end of the draft, and the API refuses one that has passed.
 */
export function shortestWindowHours(draftCompletedAt: string, now: number): number {
  return Math.max(1, Math.floor((now - Date.parse(draftCompletedAt)) / 3_600_000) + 1);
}

/** How long until `closesAt`, roughly: "3 hours left", "12 minutes left", "10 seconds left". */
export function timeLeft(closesAt: string, now: number): string {
  const ms = Date.parse(closesAt) - now;
  if (ms <= 0) return "Voting has closed";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) {
    const seconds = Math.ceil(ms / 1000);
    return `${seconds} second${seconds === 1 ? "" : "s"} left`;
  }
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} left`;
  const days = Math.floor(hours / 24);
  return `${days} days left`;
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
