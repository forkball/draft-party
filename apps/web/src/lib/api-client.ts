import { browser } from "$app/env";
import { PUBLIC_API_URL } from "$app/env/public";
import { createApiClient, type ApiClient } from "./api.ts";
import { createGuestSession, type GuestSession } from "./guest.ts";

let guestSession: GuestSession | undefined;

/** This browser's guest identity. Only in the browser: the server has no guest. */
function guest(): GuestSession {
  guestSession ??= createGuestSession({
    storage: () => localStorage,
    issueToken: async () => {
      const api = createApiClient({ baseUrl: PUBLIC_API_URL });
      const { token } = await api.post<{ token: string }>("/api/guests");
      return token;
    },
  });
  return guestSession;
}

/**
 * An API client for this environment. In `load` functions, pass SvelteKit's `fetch`.
 * In the browser, requests carry the guest token, which is created on first use.
 */
export function apiClient(fetch?: typeof globalThis.fetch): ApiClient {
  if (!browser) return createApiClient({ baseUrl: PUBLIC_API_URL, fetch });
  return createApiClient({
    baseUrl: PUBLIC_API_URL,
    fetch,
    getToken: () => guest().getToken(),
    renewToken: () => guest().renewToken(),
  });
}
