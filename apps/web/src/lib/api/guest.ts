/** Where the browser keeps its guest token. */
export const GUEST_TOKEN_KEY = "draft-party:guest-token";

export interface GuestSessionOptions {
  /** Usually `localStorage`. Reading it can throw (private browsing, blocked storage). */
  storage: () => Pick<Storage, "getItem" | "setItem" | "removeItem"> | undefined;
  /**
   * Asks the API for a new guest token (`POST /api/guests`), sending the
   * token being replaced, if any: when it's an account's, the new guest
   * remembers that account, so it can't vote with the crowd in its rooms.
   */
  issueToken: (previous: string | null) => Promise<string>;
}

export interface GuestSession {
  /** The stored token, or a new one from the API on the first visit. */
  getToken(): Promise<string>;
  /**
   * Gets a new guest token: the API rejected the current one, or the player
   * signed out. Pass the token that was rejected: if the current one is a
   * different token, a request that was sent before an earlier renewal
   * finished is only now hearing back, and the current token is returned
   * instead of discarding the one that just replaced it.
   */
  renewToken(rejected?: string | null): Promise<string>;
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

  async function getToken(previous: string | null = null) {
    token ??= read();
    if (token) return token;
    issuing ??= issueToken(previous)
      .then((issued) => {
        token = issued;
        write(issued);
        return issued;
      })
      .finally(() => (issuing = null));
    return issuing;
  }

  return {
    getToken: () => getToken(),
    async renewToken(rejected) {
      // Storage first: another tab may have renewed since this one last looked.
      const current = read() ?? token;
      if (rejected) {
        if (issuing) return issuing;
        if (current && current !== rejected) {
          token = current;
          return current;
        }
      }
      token = null;
      write(null);
      return getToken(rejected ?? current);
    },
    setToken(value) {
      token = value;
      write(value);
    },
  };
}
