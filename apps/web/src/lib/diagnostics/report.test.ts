import { describe, expect, test, vi } from "vitest";
import type { ErrorDetails } from "./details.ts";
import { createReporter, isOurs, toReport } from "./report.ts";

const details = (overrides: Partial<ErrorDetails> = {}): ErrorDetails => ({
  id: "ab12cd34",
  where: "browser",
  time: "2026-12-04T17:45:00.000Z",
  path: "/vote/ABCDEF",
  version: "1",
  status: 500,
  name: "TypeError",
  message: "boom",
  stack: "at a\nat b",
  userAgent: "Mozilla/5.0",
  ...overrides,
});

describe("createReporter", () => {
  test("posts each error once to the API", () => {
    const fetchFn = vi.fn(async () => new Response(null, { status: 204 }));
    const reporter = createReporter({ apiUrl: "https://api.example.com/", fetchFn });
    reporter.report(details(), "navigation");
    reporter.report(details(), "navigation");

    expect(fetchFn).toHaveBeenCalledOnce();
    const [url, init] = fetchFn.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.example.com/api/client-errors");
    expect(init).toMatchObject({ method: "POST", keepalive: true });
    expect(JSON.parse(init.body as string)).toMatchObject({ id: "ab12cd34", kind: "navigation" });
  });

  test("sends a few per page at most, and swallows its own failures", async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError("offline");
    });
    const reporter = createReporter({ apiUrl: "https://api.example.com", fetchFn });
    for (let i = 0; i < 8; i++) reporter.report(details({ id: `id-${i}` }), "uncaught");
    expect(fetchFn).toHaveBeenCalledTimes(5);
    await Promise.resolve();
  });
});

describe("toReport", () => {
  test("keeps one-line fields on one line, and stacks to their lines", () => {
    const report = toReport(details({ message: "a\nb\tc", stack: "at a\r\nat b" }), "navigation");
    expect(report.message).toBe("a b c");
    expect(report.stack).toBe("at a \nat b");
  });

  test("errors outside a navigation have no status", () => {
    expect(toReport(details(), "rejection").status).toBeUndefined();
  });
});

describe("isOurs", () => {
  const origin = "https://draft-party.example";
  test("by the script an uncaught error came from", () => {
    expect(isOurs(origin, { filename: `${origin}/_app/immutable/chunk.js` })).toBe(true);
    expect(isOurs(origin, { filename: "chrome-extension://abc/content.js" })).toBe(false);
  });

  test("by the stack, for a rejection", () => {
    const ours = new Error("x");
    ours.stack = `Error: x\n    at f (${origin}/_app/immutable/chunk.js:1:2)`;
    expect(isOurs(origin, { error: ours })).toBe(true);
    expect(isOurs(origin, { error: new Error("from elsewhere") })).toBe(false);
    expect(isOurs(origin, { error: "a string" })).toBe(false);
  });
});
