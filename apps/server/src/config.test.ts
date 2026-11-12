import { describe, expect, test } from "vitest";
import { ConfigError, loadConfig } from "./config.ts";

// The only required variable.
const DATABASE_URL = "postgres://user:secret@localhost:55432/draft_party";

describe("loadConfig", () => {
  test("uses defaults when only the required variables are set", () => {
    expect(loadConfig({ DATABASE_URL })).toEqual({
      nodeEnv: "development",
      host: "0.0.0.0",
      port: 8080,
      logLevel: "info",
      databaseUrl: DATABASE_URL,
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
      }),
    ).toEqual({
      nodeEnv: "production",
      host: "127.0.0.1",
      port: 3000,
      logLevel: "debug",
      databaseUrl: "postgresql://db.example.com:5432/postgres",
    });
  });

  test("treats empty strings as unset", () => {
    expect(loadConfig({ DATABASE_URL, PORT: "", LOG_LEVEL: "" })).toMatchObject({
      port: 8080,
      logLevel: "info",
    });
  });

  test.each([
    { env: { PORT: "abc" }, variable: "PORT" },
    { env: { PORT: "80.5" }, variable: "PORT" },
    { env: { PORT: "-1" }, variable: "PORT" },
    { env: { PORT: "65536" }, variable: "PORT" },
    { env: { LOG_LEVEL: "verbose" }, variable: "LOG_LEVEL" },
    { env: { NODE_ENV: "staging" }, variable: "NODE_ENV" },
    { env: { DATABASE_URL: undefined }, variable: "DATABASE_URL" },
    { env: { DATABASE_URL: "" }, variable: "DATABASE_URL" },
    { env: { DATABASE_URL: "not a url" }, variable: "DATABASE_URL" },
    { env: { DATABASE_URL: "mysql://localhost/db" }, variable: "DATABASE_URL" },
  ])("rejects $env and names $variable", ({ env, variable }) => {
    expect(() => loadConfig({ DATABASE_URL, ...env })).toThrow(ConfigError);
    expect(() => loadConfig({ DATABASE_URL, ...env })).toThrow(
      new RegExp(`^\\s+${variable}:`, "m"),
    );
  });

  test("names every invalid variable at once", () => {
    expect(() => loadConfig({ PORT: "abc", LOG_LEVEL: "verbose" })).toThrow(
      /PORT:[\s\S]*LOG_LEVEL:[\s\S]*DATABASE_URL:/,
    );
  });

  test("never shows the database URL, which holds the password", () => {
    expect(() => loadConfig({ DATABASE_URL: "http://user:secret@localhost/db" })).toThrow(
      /^(?![\s\S]*secret)/,
    );
  });
});
