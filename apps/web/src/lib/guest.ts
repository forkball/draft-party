/** Where the browser keeps its guest token. */
export const GUEST_TOKEN_KEY = "draft-party:guest-token";

export interface GuestSessionOptions {
  /** Usually `localStorage`. Reading it can throw (private browsing, blocked storage). */
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined;
  /** Asks the API for a new guest token (`POST /api/guests`). */
  issueToken: () => Promise<string>;
}

export interface GuestSession {
  /** The stored token, or a new one from the API on the first visit. */
  getToken(): Promise<string>;
  /** Forgets the current token and gets a new guest one: the API rejected it, or the player signed out. */
  renewToken(): Promise<string>;
  /** Replaces the token with an account's, after signing in. */
  setToken(token: string): void;
}

/**
 * Keeps this browser's guest identity. The token lives in storage so the same
 * guest comes back on later visits. When storage is unavailable, it's kept in
 * memory, so the guest lasts until the page is closed.
 */
export function createGuestSession({ storage, issueToken }: GuestSessionOptions): GuestSession {
  let token: string | null = null;
  // Requests that start together share one new token instead of minting several.
  let issuing: Promise<string> | null = null;

  function read(): string | null {
    try {
      return storage()?.getItem(GUEST_TOKEN_KEY) || null;
    } catch {
      return null;
    }
  }

  function write(value: string | null) {
    try {
      if (value) storage()?.setItem(GUEST_TOKEN_KEY, value);
      else storage()?.removeItem(GUEST_TOKEN_KEY);
    } catch {
      // Keep going with the in-memory token.
    }
  }

  async function getToken() {
    token ??= read();
    if (token) return token;
    issuing ??= issueToken()
      .then((issued) => {
        token = issued;
        write(issued);
        return issued;
      })
      .finally(() => (issuing = null));
    return issuing;
  }

  return {
    getToken,
    async renewToken() {
      token = null;
      write(null);
      return getToken();
    },
    setToken(value) {
      token = value;
      write(value);
    },
  };
}
