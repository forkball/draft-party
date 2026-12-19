import { afterEach, expect, test, vi } from "vitest";
import { prefersReducedMotion } from "./motion.ts";

afterEach(() => vi.unstubAllGlobals());

test("follows the device's reduced motion setting", () => {
  for (const matches of [true, false]) {
    vi.stubGlobal("matchMedia", (query: string) => ({
      matches: matches && query === "(prefers-reduced-motion: reduce)",
    }));
    expect(prefersReducedMotion()).toBe(matches);
  }
});

test("is false without matchMedia, as on the server", () => {
  vi.stubGlobal("matchMedia", undefined);
  expect(prefersReducedMotion()).toBe(false);
});
