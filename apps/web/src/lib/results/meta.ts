import type { ResultsResponse } from "@draft/api";

/** The page's title, also its `og:title`. */
export function resultsTitle(code: string): string {
  return `Lineups · Room ${code} · Draft Party`;
}

/**
 * A one-line preview for chat apps: each player's headliner, the top of their
 * bill. For example "Ana: Radiohead · Ben: Björk".
 */
export function resultsDescription(results: ResultsResponse): string {
  const lines = results.players
    .filter((player) => player.lineup.length > 0)
    .map((player) => `${player.displayName}: ${player.lineup[0]!.name}`);
  return lines.length > 0 ? lines.join(" · ") : "The lineups from a Draft Party draft.";
}

/** Only public rooms belong in search engines. */
export function isIndexable(results: ResultsResponse | null): boolean {
  return results?.votingAudience === "public";
}
