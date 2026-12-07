import { LOT_BREAK_MS, MAX_LOT_BREAK_MS } from "@draft/game";
import { z } from "zod";

const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

/** A web origin exactly as browsers send it: scheme, host and port, nothing else. */
function isOrigin(value: string): boolean {
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
}

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  HOST: z.string().min(1).default("0.0.0.0"),
  // 0 lets the OS pick a free port (used by tests).
  PORT: z.coerce.number().int().min(0).max(65535).default(8080),
  LOG_LEVEL: z.enum(LOG_LEVELS).default("info"),
  DATABASE_URL: z.url({
    protocol: /^postgres(ql)?$/,
    error: "must be a postgres:// or postgresql:// URL",
  }),
  GUEST_TOKEN_SECRET: z.string({ error: "is required" }).min(32, "must be at least 32 characters"),
  ALLOWED_ORIGINS: z
    .string()
    .default("")
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean),
    )
    .refine((origins) => origins.every(isOrigin), {
      error: "must be comma-separated origins, like https://example.com,http://localhost:5173",
    }),
  ALLOWED_ORIGIN_PATTERN: z
    .string()
    .optional()
    .refine((value) => value === undefined || (value.startsWith("^") && value.endsWith("$")), {
      error: "must be anchored with ^ and $",
    })
    .transform((value, ctx) => {
      if (value === undefined) return null;
      try {
        return new RegExp(value);
      } catch {
        ctx.addIssue({ code: "custom", message: "must be a valid regular expression" });
        return z.NEVER;
      }
    }),
  // Whether a proxy that overwrites client-supplied forwarding headers, like Fly's, is in front
  // of the API. Only then are X-Forwarded-For and Fly-Client-IP the client's real address; anywhere
  // else the client sets them, so trusting them lets one client dodge the rate limits. Off by
  // default, and independent of NODE_ENV: a production image runs in CI and locally too.
  BEHIND_FLY_PROXY: z.stringbool().default(false),
  CATALOG_PATH: z.string().optional(),
  // Looks up artists admins add, so their tier comes from their listeners. Optional: without
  // it, an admin picks the tier.
  LASTFM_API_KEY: z.string().min(1).optional(),
  // How many guest tokens one IP can get a minute. The end-to-end tests raise it,
  // because every browser they open is a new guest.
  GUEST_RATE_LIMIT: z.coerce.number().int().min(1).default(10),
  // After a restart, a countdown that ran out while the server was down gets this long.
  RESUME_GRACE_MS: z.coerce.number().int().min(0).max(60_000).default(5_000),
  // The break between lots in new drafts. The end-to-end tests shorten it.
  LOT_BREAK_MS: z.coerce.number().int().min(0).max(MAX_LOT_BREAK_MS).default(LOT_BREAK_MS),
});

/** Variables whose values never appear in error messages, because they hold secrets. */
const SECRET_VARIABLES: ReadonlySet<string> = new Set([
  "DATABASE_URL",
  "GUEST_TOKEN_SECRET",
  "LASTFM_API_KEY",
]);

export interface Config {
  nodeEnv: "development" | "production" | "test";
  host: string;
  port: number;
  logLevel: (typeof LOG_LEVELS)[number];
  databaseUrl: string;
  /** Signs guest tokens. */
  guestTokenSecret: string;
  /** Web origins allowed to call the API (CORS). */
  allowedOrigins: string[];
  /** Also allowed: origins matching this, like the web app's preview deployments. */
  allowedOriginPattern: RegExp | null;
  /** Behind Fly's proxy: trust its forwarding headers for the client's IP. */
  behindFlyProxy: boolean;
  /** The artist catalog's YAML file. Unset means the one in `@draft/catalog`. */
  catalogPath: string | undefined;
  /** For looking up artists admins add. Unset means admins pick their tier. */
  lastfmApiKey: string | undefined;
  /** New guest tokens one IP can get a minute. */
  guestRateLimit: number;
  /** After a restart, how long players get before a countdown that ran out ends. */
  resumeGraceMs: number;
  /** The break between lots in drafts that start from now on. */
  lotBreakMs: number;
}

export class ConfigError extends Error {
  override name = "ConfigError";
}

/**
 * Reads and validates the server's configuration from environment variables.
 * Throws a ConfigError naming every invalid variable.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // Treat empty strings as unset, so `PORT=` falls back to the default.
  const input = Object.fromEntries(
    Object.keys(EnvSchema.shape).map((key) => [key, env[key] === "" ? undefined : env[key]]),
  );
  const result = EnvSchema.safeParse(input);
  if (!result.success) {
    const problems = result.error.issues.map((issue) => {
      const name = String(issue.path[0]);
      const got = SECRET_VARIABLES.has(name) ? "" : ` (got ${JSON.stringify(input[name])})`;
      return `  ${issue.path.join(".")}: ${issue.message}${got}`;
    });
    throw new ConfigError(`Invalid environment variables:\n${problems.join("\n")}`);
  }
  const data = result.data;
  return {
    nodeEnv: data.NODE_ENV,
    host: data.HOST,
    port: data.PORT,
    logLevel: data.LOG_LEVEL,
    databaseUrl: data.DATABASE_URL,
    guestTokenSecret: data.GUEST_TOKEN_SECRET,
    allowedOrigins: data.ALLOWED_ORIGINS,
    allowedOriginPattern: data.ALLOWED_ORIGIN_PATTERN,
    behindFlyProxy: data.BEHIND_FLY_PROXY,
    catalogPath: data.CATALOG_PATH,
    lastfmApiKey: data.LASTFM_API_KEY,
    guestRateLimit: data.GUEST_RATE_LIMIT,
    resumeGraceMs: data.RESUME_GRACE_MS,
    lotBreakMs: data.LOT_BREAK_MS,
  };
}
