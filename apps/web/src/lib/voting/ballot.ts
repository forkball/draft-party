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

/** What a ranked position is worth: last place 1 point, the next one up 2, and so on. */
export function pointsFor(index: number, count: number): number {
  return count - index;
}

/** A score with its unit: votes for head-to-head, points for ranked. */
export function scoreLabel(score: number, format: BallotFormat): string {
  const unit = format === "head_to_head" ? "vote" : "point";
  return `${score} ${unit}${score === 1 ? "" : "s"}`;
}

/** How long until `closesAt`, roughly: "3 hours left", "12 minutes left", "less than a minute left". */
export function timeLeft(closesAt: string, now: number): string {
  const ms = Date.parse(closesAt) - now;
  if (ms <= 0) return "Voting has closed";
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return "Less than a minute left";
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"} left`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `${hours} hour${hours === 1 ? "" : "s"} left`;
  const days = Math.floor(hours / 24);
  return `${days} days left`;
}

/** Joins names as "Ana", "Ana and Ben", "Ana, Ben and Cal". */
export function listNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}

/**
 * Why the winners won, when the top score was tied: the lineup that spent
 * less, or a shared win. `null` when one lineup had the top score.
 */
export function tiebreakNote(pick: Pick, nameOf: (playerId: string) => string): string | null {
  const winners = listNames(pick.winners.map(nameOf));
  if (pick.tiebreak === "spend") {
    return `Tied at the top, so the lineup that spent less wins: ${winners}.`;
  }
  if (pick.tiebreak === "shared") {
    return `Tied at the top, and they spent the same, so ${winners} share the win.`;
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
