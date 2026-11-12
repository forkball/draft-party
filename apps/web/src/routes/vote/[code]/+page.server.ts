import { error } from "@sveltejs/kit";
import { ApiError } from "#lib/api.ts";
import { apiClient } from "#lib/api-client.ts";
import type { PageServerLoad } from "./$types";

// Rendered on the server, so shared links get a real title and preview.
// Until the voting API exists, it fetches /health to prove the round trip.
export const load: PageServerLoad = async ({ params, fetch }) => {
  try {
    const health = await apiClient(fetch).get<{ status: string }>("/health");
    return { code: params.code, apiStatus: health.status };
  } catch (cause) {
    if (cause instanceof ApiError) {
      // SvelteKit doesn't log errors thrown with error(), so without this the cause is lost.
      console.error(cause);
      error(502, "The API is unreachable");
    }
    throw cause;
  }
};
