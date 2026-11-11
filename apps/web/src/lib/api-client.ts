import { PUBLIC_API_URL } from "$app/env/public";
import { createApiClient, type ApiClient } from "./api.ts";

/** An API client for this environment. In `load` functions, pass SvelteKit's `fetch`. */
export function apiClient(fetch?: typeof globalThis.fetch): ApiClient {
  return createApiClient({ baseUrl: PUBLIC_API_URL, fetch });
}
