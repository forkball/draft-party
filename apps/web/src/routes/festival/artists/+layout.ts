import { error } from "@sveltejs/kit";
import { ApiError, apiClient, artists } from "#lib/api/endpoints.ts";
import type { LayoutLoad } from "./$types";

// Loaded once for the list and the suggestion form, so going from one to the
// other doesn't fetch it again. Not prerendered: the catalog changes with deploys.
export const load: LayoutLoad = async ({ fetch }) => {
  try {
    return { artists: await artists(apiClient(fetch)).list() };
  } catch (cause) {
    if (cause instanceof ApiError) {
      // SvelteKit doesn't log errors thrown with error(), so without this the cause is lost.
      console.error(cause);
      error(502, "Couldn't load the artists. Try again in a moment.");
    }
    throw cause;
  }
};
