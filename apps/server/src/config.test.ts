import { describe, expect, test } from "vitest";
import { ConfigError, loadConfig } from "./config.ts";

// The required variables.
const DATABASE_URL = "postgres://user:secret@localhost:55432/draft_party";
const GUEST_TOKEN_SECRET = "s".repeat(32);
const required = { DATABASE_URL, GUEST_TOKEN_SECRET };

describe("loadConfig", () => {
  test("uses defaults when only the required variables are set", () => {
    expect(loadConfig(required)).toEqual({
      nodeEnv: "development",
      host: "0.0.0.0",
      port: 8080,
      logLevel: "info",
      databaseUrl: DATABASE_URL,
      guestTokenSecret: GUEST_TOKEN_SECRET,
      allowedOrigins: [],
      allowedOriginPattern: null,
      behindFlyProxy: false,
      catalogPath: undefined,
      sampleSource: "deezer",
      resendApiKey: null,
      mailFrom: null,
      webUrl: "http://localhost:5173",
      guestRateLimit: 10,
      resumeGraceMs: 5_000,
      slowDraftStepMs: 250,
      lotBreakMs: 3_000,
    });
  });

  test("reads every variable", () => {
    expect(
      loadConfig({
        NODE_ENV: "production",
        HOST: "127.0.0.1",
        PORT: "3000",
        LOG_LEVEL: "debug",
        DATABASE_URL: "postgresql://db.example.com:5432/postgres",
        GUEST_TOKEN_SECRET,
        ALLOWED_ORIGINS: "https://draft.example.com, http://localhost:5173",
        ALLOWED_ORIGIN_PATTERN: "^https://draft-[a-z0-9]+\\.example\\.com$",
        BEHIND_FLY_PROXY: "true",
        CATALOG_PATH: "/app/artists.yml",
        SAMPLE_SOURCE: "itunes",
        RESEND_API_KEY: "re_key",
        MAIL_FROM: "Draft Party <noreply@draft.example.com>",
        WEB_URL: "https://draft.example.com",
        GUEST_RATE_LIMIT: "100",
        RESUME_GRACE_MS: "0",
        SLOW_DRAFT_STEP_MS: "0",
        LOT_BREAK_MS: "500",
      }),
    ).toEqual({
      nodeEnv: "production",
      host: "127.0.0.1",
      port: 3000,
      logLevel: "debug",
      databaseUrl: "postgresql://db.example.com:5432/postgres",
      guestTokenSecret: GUEST_TOKEN_SECRET,
      allowedOrigins: ["https://draft.example.com", "http://localhost:5173"],
      allowedOriginPattern: /^https:\/\/draft-[a-z0-9]+\.example\.com$/,
      behindFlyProxy: true,
      catalogPath: "/app/artists.yml",
      sampleSource: "itunes",
      resendApiKey: "re_key",
      mailFrom: "Draft Party <noreply@draft.example.com>",
      webUrl: "https://draft.example.com",
      guestRateLimit: 100,
      resumeGraceMs: 0,
      slowDraftStepMs: 0,
      lotBreakMs: 500,
    });
  });

  test("in production, a Resend key needs a From line and the web app's origin", () => {
    const key = { ...required, NODE_ENV: "production", RESEND_API_KEY: "re_key" };
    expect(() => loadConfig(key)).toThrow(/MAIL_FROM: is required[\s\S]*WEB_URL: is required/);
    expect(() => loadConfig({ ...key, NODE_ENV: "development" })).not.toThrow();
    expect(() => loadConfig({ ...required, NODE_ENV: "production" })).not.toThrow();
    expect(() => loadConfig({ ...required, WEB_URL: "https://draft.example.com/path" })).toThrow(
      /WEB_URL: must be an origin/,
    );
  });

  test("BEHIND_FLY_PROXY is independent of NODE_ENV", () => {
    expect(loadConfig({ ...required, NODE_ENV: "production" }).behindFlyProxy).toBe(false);
    expect(
      loadConfig({ ...required, NODE_ENV: "development", BEHIND_FLY_PROXY: "true" }),
    ).toMatchObject({
      nodeEnv: "development",
      behindFlyProxy: true,
    });
  });

  test.each([
    { value: "true", expected: true },
    { value: "1", expected: true },
    { value: "false", expected: false },
    { value: "0", expected: false },
    { value: "", expected: false },
  ])("reads BEHIND_FLY_PROXY=$value as $expected", ({ value, expected }) => {
    expect(loadConfig({ ...required, BEHIND_FLY_PROXY: value }).behindFlyProxy).toBe(expected);
  });

  test("treats empty strings as unset", () => {
    expect(loadConfig({ ...required, PORT: "", LOG_LEVEL: "" })).toMatchObject({
      port: 8080,
      logLevel: "info",
    });
  });

  test.each([
    { env: { PORT: "abc" }, variable: "PORT" },
    { env: { GUEST_RATE_LIMIT: "0" }, variable: "GUEST_RATE_LIMIT" },
    { env: { RESUME_GRACE_MS: "-1" }, variable: "RESUME_GRACE_MS" },
    { env: { RESUME_GRACE_MS: "60001" }, variable: "RESUME_GRACE_MS" },
    { env: { SLOW_DRAFT_STEP_MS: "-1" }, variable: "SLOW_DRAFT_STEP_MS" },
    { env: { LOT_BREAK_MS: "-1" }, variable: "LOT_BREAK_MS" },
    { env: { LOT_BREAK_MS: "60001" }, variable: "LOT_BREAK_MS" },
    { env: { PORT: "80.5" }, variable: "PORT" },
    { env: { PORT: "-1" }, variable: "PORT" },
    { env: { PORT: "65536" }, variable: "PORT" },
    { env: { LOG_LEVEL: "verbose" }, variable: "LOG_LEVEL" },
    { env: { NODE_ENV: "staging" }, variable: "NODE_ENV" },
    { env: { BEHIND_FLY_PROXY: "maybe" }, variable: "BEHIND_FLY_PROXY" },
    { env: { DATABASE_URL: undefined }, variable: "DATABASE_URL" },
    { env: { DATABASE_URL: "" }, variable: "DATABASE_URL" },
    { env: { DATABASE_URL: "not a url" }, variable: "DATABASE_URL" },
    { env: { DATABASE_URL: "mysql://localhost/db" }, variable: "DATABASE_URL" },
    { env: { GUEST_TOKEN_SECRET: undefined }, variable: "GUEST_TOKEN_SECRET" },
    { env: { GUEST_TOKEN_SECRET: "s".repeat(31) }, variable: "GUEST_TOKEN_SECRET" },
    { env: { ALLOWED_ORIGINS: "localhost:5173" }, variable: "ALLOWED_ORIGINS" },
    { env: { ALLOWED_ORIGINS: "https://example.com/" }, variable: "ALLOWED_ORIGINS" },
    { env: { ALLOWED_ORIGINS: "https://example.com/app" }, variable: "ALLOWED_ORIGINS" },
    { env: { ALLOWED_ORIGINS: "https://ok.com,*" }, variable: "ALLOWED_ORIGINS" },
    {
      env: { ALLOWED_ORIGIN_PATTERN: "https://.*\\.vercel\\.app" },
      variable: "ALLOWED_ORIGIN_PATTERN",
    },
    { env: { ALLOWED_ORIGIN_PATTERN: "^https://(unclosed$" }, variable: "ALLOWED_ORIGIN_PATTERN" },
  ])("rejects $env and names $variable", ({ env, variable }) => {
    expect(() => loadConfig({ ...required, ...env })).toThrow(ConfigError);
    expect(() => loadConfig({ ...required, ...env })).toThrow(new RegExp(`^\\s+${variable}:`, "m"));
  });

  test("names every invalid variable at once", () => {
    expect(() => loadConfig({ PORT: "abc", LOG_LEVEL: "verbose" })).toThrow(
      /PORT:[\s\S]*LOG_LEVEL:[\s\S]*DATABASE_URL:[\s\S]*GUEST_TOKEN_SECRET:/,
    );
  });

  test.each([
    { DATABASE_URL: "http://user:hunter2@localhost/db" },
    { GUEST_TOKEN_SECRET: "hunter2" },
  ])("never shows the value of a secret: %o", (env) => {
    expect(() => loadConfig({ ...required, ...env })).toThrow(/^(?![\s\S]*hunter2)/);
  });
});
