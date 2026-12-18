import { createHash, randomBytes } from "node:crypto";

// The rules for a "Forgot your password?" link, free of the database so they're tested directly.

/** Long enough to read the email and pick a password; short enough that an old inbox is no use. */
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

/**
 * Links sent to one account in `RESET_LIMIT_WINDOW_MS`: enough for "it didn't
 * arrive, send another" a couple of times, too few to flood someone's inbox.
 */
export const RESETS_PER_ACCOUNT = 3;
export const RESET_LIMIT_WINDOW_MS = 60 * 60 * 1000;

/**
 * 32 random bytes: unguessable, so a plain SHA-256 is enough to store. scrypt
 * protects secrets people choose; this one the machine chooses. `token` goes in
 * the email and nowhere else; `hash` goes in the database.
 */
export function newResetToken(): { token: string; hash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, hash: hashResetToken(token) };
}

export function hashResetToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/** The shape `newResetToken` makes. Anything else is an expired link, without a lookup. */
export const RESET_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;
