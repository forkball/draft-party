import { createSigner, createVerifier } from "fast-jwt";
import { v7 as uuidv7 } from "uuid";

/** How long a guest token is valid. There's no refresh: after a year, the browser gets a new identity. */
export const GUEST_TOKEN_TTL_MS = 365 * 24 * 60 * 60 * 1000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Who a token belongs to. The player ID is the same for a guest and, later, a registered user. */
export interface Identity {
  playerId: string;
}

export interface GuestTokens {
  /** Creates a new guest identity and its token. */
  issue(): { token: string; playerId: string };
  /**
   * Returns the player a token belongs to, or null if it's malformed, tampered
   * with, expired, signed with another key or not a guest token. A plain
   * function, so the socket handshake can use it too.
   */
  verify(token: string): Identity | null;
}

/**
 * Guest tokens are HS256 JWTs: `sub` is the player ID (a UUIDv7), `typ` is
 * "guest", and they expire after a year. They're stateless: nothing is stored.
 * `clock` is for tests, as epoch milliseconds.
 */
export function createGuestTokens(secret: string, clock: () => number = Date.now): GuestTokens {
  const verifier = (clockTimestamp: number) =>
    createVerifier({
      key: secret,
      algorithms: ["HS256"],
      requiredClaims: ["sub", "typ", "exp"],
      clockTimestamp,
    });

  return {
    issue() {
      const playerId = uuidv7();
      const sign = createSigner({
        key: secret,
        algorithm: "HS256",
        expiresIn: GUEST_TOKEN_TTL_MS,
        clockTimestamp: clock(),
      });
      return { token: sign({ sub: playerId, typ: "guest" }), playerId };
    },

    verify(token) {
      let payload: { sub?: unknown; typ?: unknown };
      try {
        payload = verifier(clock())(token);
      } catch {
        return null;
      }
      if (payload.typ !== "guest" || typeof payload.sub !== "string" || !UUID.test(payload.sub)) {
        return null;
      }
      return { playerId: payload.sub };
    },
  };
}
