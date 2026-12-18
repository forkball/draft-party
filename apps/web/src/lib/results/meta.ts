import type { ResultsResponse } from "@draft/api";
import { listOf } from "../format.ts";

/** The browser tab's title. */
export function resultsTitle(code: string): string {
  return `Lineups · Room ${code} · Draft Party`;
}

/** The results page's title in link previews, which name no room. */
export const RESULTS_CARD_TITLE = "The lineups are in · Draft Party";

/**
 * A one-line preview for chat apps: each lineup's headliner, the top of its bill, like
 * "Headliners: Radiohead and Björk". It names no players: outside voters mustn't see
 * whose lineup is whose, and chat apps keep a preview long after voting ends.
 */
export function resultsDescription(results: ResultsResponse): string {
  const headliners = results.players.flatMap((player) => player.lineup.slice(0, 1));
  return headliners.length > 0
    ? `Headliners: ${listOf(headliners.map((entry) => entry.name))}.`
    : "The lineups from a Draft Party draft.";
}

/** Only public rooms belong in search engines. */
export function isIndexable(results: ResultsResponse | null): boolean {
  return results?.votingAudience === "public";
}
