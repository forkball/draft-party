import { describe, expect, test } from "vitest";
import { ConfigError, loadConfig } from "./config.ts";

describe("loadConfig", () => {
  test("uses defaults when nothing is set", () => {
    expect(loadConfig({})).toEqual({
      nodeEnv: "development",
      host: "0.0.0.0",
      port: 8080,
      logLevel: "info",
    });
  });

  test("reads every variable", () => {
    expect(
      loadConfig({ NODE_ENV: "production", HOST: "127.0.0.1", PORT: "3000", LOG_LEVEL: "debug" }),
    ).toEqual({ nodeEnv: "production", host: "127.0.0.1", port: 3000, logLevel: "debug" });
  });

  test("treats empty strings as unset", () => {
    expect(loadConfig({ PORT: "", LOG_LEVEL: "" })).toMatchObject({ port: 8080, logLevel: "info" });
  });

  test.each([
    { env: { PORT: "abc" }, variable: "PORT" },
    { env: { PORT: "80.5" }, variable: "PORT" },
    { env: { PORT: "-1" }, variable: "PORT" },
    { env: { PORT: "65536" }, variable: "PORT" },
    { env: { LOG_LEVEL: "verbose" }, variable: "LOG_LEVEL" },
    { env: { NODE_ENV: "staging" }, variable: "NODE_ENV" },
  ])("rejects $env and names $variable", ({ env, variable }) => {
    expect(() => loadConfig(env)).toThrow(ConfigError);
    expect(() => loadConfig(env)).toThrow(new RegExp(`^\\s+${variable}:`, "m"));
  });

  test("names every invalid variable at once", () => {
    expect(() => loadConfig({ PORT: "abc", LOG_LEVEL: "verbose" })).toThrow(
      /PORT:[\s\S]*LOG_LEVEL:/,
    );
  });
});
