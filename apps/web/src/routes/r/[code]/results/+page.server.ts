import type { ResultsResponse } from "@draft/api";
import { error } from "@sveltejs/kit";
import { ApiError, apiClient, rooms } from "#lib/api.ts";
import type { PageServerLoad } from "./$types";

export type ResultsAccess =
  // The server could load them: the page is complete, meta tags included.
  | "public"
  // Only the room's players can see them. The server has no guest token, so the
  // browser loads them with its own.
  | "players_only"
  // The draft is still going.
  | "not_finished";

// Rendered on the server, so shared links get a real title and preview.
export const load: PageServerLoad = async ({ params, fetch }) => {
  const code = params.code.toUpperCase();
  try {
    const results = await rooms(apiClient(fetch)).results(code);
    return { code, results, access: "public" as ResultsAccess };
  } catch (cause) {
    if (!(cause instanceof ApiError)) throw cause;
    const none = { code, results: null as ResultsResponse | null };
    if (cause.code === "not_a_player") return { ...none, access: "players_only" as ResultsAccess };
    if (cause.code === "draft_not_finished") {
      return { ...none, access: "not_finished" as ResultsAccess };
    }
    if (cause.code === "room_not_found") error(404, "There's no room with that code");
    // SvelteKit doesn't log errors thrown with error(), so without this the cause is lost.
    console.error(cause);
    error(502, "The API is unreachable");
  }
};
