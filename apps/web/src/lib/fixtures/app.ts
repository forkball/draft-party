import type { AuthResponse } from "@draft/api";
import { vi } from "vitest";

// Stand-ins for SvelteKit's `$app/navigation` and `$app/state`, which only exist in an app.
// A test mocks them with these: vi.mock("$app/state", () => import("#lib/fixtures/app.ts")).

export const goto = vi.fn();

/** The page's URL, which a test sets before rendering. */
export const pageUrl = { current: new URL("https://draft.example/") };

export const page = {
  get url() {
    return pageUrl.current;
  },
};

/** What signing in or up answers for the account "ana". */
export const signedIn: AuthResponse = {
  token: "account-token",
  me: {
    playerId: "p1",
    account: {
      username: "ana",
      email: "ana@example.com",
      displayName: null,
      color: null,
      isAdmin: false,
    },
  },
};
