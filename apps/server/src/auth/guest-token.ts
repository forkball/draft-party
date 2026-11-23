import { createSigner, createVerifier } from "fast-jwt";
import { v7 as uuidv7 } from "uuid";

/** How long a guest token is valid. There's no refresh: after a year, the browser gets a new identity. */
export const GUEST_TOKEN_TTL_MS = 365 * 24 * 60 * 60 * 1000;

/**
 * How long an account token is valid. Tokens can't be revoked, so it's shorter
 * than a guest's: a lost device stays signed in for at most this long. After
 * it, the player signs in with a new email link.
 */
export const ACCOUNT_TOKEN_TTL_MS = 90 * 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Who a token belongs to. A guest who signs up keeps their player ID. */
export interface Identity {
  playerId: string;
  /** Whether the token came from signing in with an email, rather than from `POST /api/guests`. */
  signedIn: boolean;
  /**
   * For a guest made when an account signed out of this browser: that
   * account's player. The guest can't vote with the crowd in its rooms.
   */
  signedOutOf: string | null;
}

export interface GuestTokens {
  /**
   * Creates a new guest identity and its token. `signedOutOf` is the account
   * player that just signed out of this browser, if any.
   */
  issue(signedOutOf?: string): { token: string; playerId: string };
  /** A token for a player who signed in to their account. */
  issueForAccount(playerId: string): string;
  /**
   * Returns the player a token belongs to, or null if it's malformed, tampered
   * with, expired, signed with another key or not a guest token. A plain
   * function, so the socket handshake can use it too.
   */
  verify(token: string): Identity | null;
}

/**
 * Tokens are HS256 JWTs: `sub` is the player ID (a UUIDv7), and `typ` is
 * "guest", expiring after a year, or "user" for a signed-in account, expiring
 * after 90 days. A guest made on signing out also has `out`, the account's
 * player ID, signed in so it can't be edited off. They're stateless: nothing is stored. `clock` is for tests, as
 * epoch milliseconds.
 */
export function createGuestTokens(secret: string, clock: () => number = Date.now): GuestTokens {
  const verifier = (clockTimestamp: number) =>
    createVerifier({
      key: secret,
      algorithms: ["HS256"],
      requiredClaims: ["sub", "typ", "exp"],
      clockTimestamp,
    });

  const sign = (playerId: string, typ: "guest" | "user", expiresIn: number, out?: string) =>
    createSigner({ key: secret, algorithm: "HS256", expiresIn, clockTimestamp: clock() })({
      sub: playerId,
      typ,
      ...(out && { out }),
    });

  return {
    issue(signedOutOf) {
      const playerId = uuidv7();
      return { token: sign(playerId, "guest", GUEST_TOKEN_TTL_MS, signedOutOf), playerId };
    },

    issueForAccount(playerId) {
      return sign(playerId, "user", ACCOUNT_TOKEN_TTL_MS);
    },

    verify(token) {
      let payload: { sub?: unknown; typ?: unknown; out?: unknown };
      try {
        payload = verifier(clock())(token);
      } catch {
        return null;
      }
      const signedIn = payload.typ === "user";
      if (
        !(signedIn || payload.typ === "guest") ||
        typeof payload.sub !== "string" ||
        !UUID.test(payload.sub)
      ) {
        return null;
      }
      const signedOutOf =
        !signedIn && typeof payload.out === "string" && UUID.test(payload.out) ? payload.out : null;
      return { playerId: payload.sub, signedIn, signedOutOf };
    },
  };
}
