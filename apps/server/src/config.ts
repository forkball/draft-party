import { z } from "zod";

const LOG_LEVELS = ["fatal", "error", "warn", "info", "debug", "trace", "silent"] as const;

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
});

/** Variables whose values never appear in error messages, because they hold secrets. */
const SECRET_VARIABLES: ReadonlySet<string> = new Set(["DATABASE_URL"]);

export interface Config {
  nodeEnv: "development" | "production" | "test";
  host: string;
  port: number;
  logLevel: (typeof LOG_LEVELS)[number];
  databaseUrl: string;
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
  const { NODE_ENV, HOST, PORT, LOG_LEVEL, DATABASE_URL } = result.data;
  return {
    nodeEnv: NODE_ENV,
    host: HOST,
    port: PORT,
    logLevel: LOG_LEVEL,
    databaseUrl: DATABASE_URL,
  };
}
