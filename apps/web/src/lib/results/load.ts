import type { ResultsResponse } from "@draft/api";
import { error } from "@sveltejs/kit";
import { ApiError, apiClient, rooms } from "../api/endpoints.ts";
import { logError } from "../server/log.ts";

export type ResultsAccess =
  // The server could load them: the page is complete, meta tags included.
  | "public"
  // Only the room's players can see them. The server has no guest token, so the
  // browser loads them with its own.
  | "players_only"
  // The draft is still going.
  | "not_finished";

/**
 * A finished room's lineups, for a page's server `load`, so shared links get a
 * real title and preview. Unknown rooms are a 404.
 */
export async function loadResults(
  fetch: typeof globalThis.fetch,
  rawCode: string,
): Promise<{ code: string; results: ResultsResponse | null; access: ResultsAccess }> {
  const code = rawCode.toUpperCase();
  try {
    return { code, results: await rooms(apiClient(fetch)).results(code), access: "public" };
  } catch (cause) {
    if (!(cause instanceof ApiError)) throw cause;
    if (cause.code === "not_a_player") return { code, results: null, access: "players_only" };
    if (cause.code === "draft_not_finished") return { code, results: null, access: "not_finished" };
    if (cause.code === "room_not_found") error(404, "There's no room with that code");
    // SvelteKit doesn't log errors thrown with error(), so without this the cause is lost.
    logError("loading results failed", { code, err: cause });
    error(502, "The API is unreachable");
  }
}
