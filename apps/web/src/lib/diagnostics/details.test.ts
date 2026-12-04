import { describe, expect, test } from "vitest";
import { describeThrown, formatDetails, redact } from "./details.ts";

describe("redact", () => {
  test("drops query strings, tokens and emails", () => {
    expect(redact("GET https://api.example.com/api/rooms/ABC?token=secret failed")).toBe(
      "GET https://api.example.com/api/rooms/ABC?… failed",
    );
    expect(redact("Authorization: Bearer abc.def")).toBe("Authorization: Bearer …");
    expect(redact("token eyJhbGciOi.eyJzdWIiOi.c2lnbmF0dXJl here")).toBe("token <token> here");
    expect(redact("no account for ana@example.com")).toBe("no account for <email>");
  });

  test("keeps package versions, and shortens pnpm's paths", () => {
    expect(
      redact("at f (../../node_modules/.pnpm/svelte@5.57.3/node_modules/svelte/src/index.js:1:2)"),
    ).toBe("at f (node_modules/svelte/src/index.js:1:2)");
    expect(redact("svelte@5.57.3")).toBe("svelte@5.57.3");
  });

  test("leaves the rest alone", () => {
    expect(redact("Cannot read properties of undefined (reading 'players')")).toBe(
      "Cannot read properties of undefined (reading 'players')",
    );
  });
});

describe("describeThrown", () => {
  test("names the error, with the top of the stack and its causes", () => {
    const error = new TypeError("boom", { cause: new Error("underneath") });
    const described = describeThrown(error);
    expect(described.name).toBe("TypeError");
    expect(described.message).toBe("boom");
    expect(described.stack).toMatch(/^at /);
    expect(described.stack).toContain("Caused by Error: underneath");
    expect(
      described.stack!.split("\n").filter((line) => line.startsWith("at ")).length,
    ).toBeLessThanOrEqual(8);
  });

  test("copes with anything thrown", () => {
    expect(describeThrown("plain")).toEqual({ name: "string", message: "plain" });
    expect(describeThrown(Object.create(null))).toEqual({ name: "unknown" });
  });
});

test("formatDetails lists what's there, one per line", () => {
  expect(
    formatDetails({
      id: "ab12cd34",
      where: "server",
      time: "2026-12-04T17:45:00.000Z",
      path: "/vote/ABCDEF",
      version: "1",
      status: 500,
      name: "TypeError",
      message: "boom",
      stack: "at a\nat b",
    }),
  ).toBe(
    "id: ab12cd34\nwhere: server\ntime: 2026-12-04T17:45:00.000Z\npath: /vote/ABCDEF\nversion: 1\nstatus: 500\nname: TypeError\nmessage: boom\nstack:\nat a\nat b",
  );
});
