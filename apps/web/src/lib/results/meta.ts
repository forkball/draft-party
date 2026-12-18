import type { ResultsResponse } from "@draft/api";

/** The browser tab's title. */
export function resultsTitle(code: string): string {
  return `Lineups · Room ${code} · Draft Party`;
}

/** The results page's title in link previews, which name no room. */
export const RESULTS_CARD_TITLE = "The lineups are in · Draft Party";

/** Only public rooms belong in search engines. */
export function isIndexable(results: ResultsResponse | null): boolean {
  return results?.votingAudience === "public";
}
