import type { Config } from "./config.ts";

/**
 * Whether a browser on `origin` may call the API: an exact match with
 * ALLOWED_ORIGINS, or a match with ALLOWED_ORIGIN_PATTERN. Used for CORS on
 * HTTP, and for the room server's socket handshake.
 */
export function createOriginCheck({
  allowedOrigins,
  allowedOriginPattern,
}: Pick<Config, "allowedOrigins" | "allowedOriginPattern">) {
  const exact = new Set(allowedOrigins);
  return function isAllowedOrigin(origin: string | undefined): boolean {
    if (!origin) return false;
    return exact.has(origin) || (allowedOriginPattern?.test(origin) ?? false);
  };
}
