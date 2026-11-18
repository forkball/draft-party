import { render, screen } from "@testing-library/svelte";
import { flushSync } from "svelte";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Countdown from "./Countdown.svelte";

const NOW = Date.UTC(2026, 10, 18, 20, 0, 0);
// The server's clock is 5 seconds ahead of this device's.
const OFFSET = 5000;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ["Date", "setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame"],
  });
  vi.setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

const timer = () => screen.getByRole("timer");
const urgent = () => timer().closest("[data-urgent]")!.getAttribute("data-urgent");

function advance(ms: number) {
  vi.advanceTimersByTime(ms);
  flushSync();
}

test("counts down to a server-time deadline, corrected by the offset", () => {
  // 7.5 seconds left in server time, though 12.5 seconds by this device's clock.
  render(Countdown, {
    deadline: NOW + OFFSET + 7500,
    serverOffset: OFFSET,
    durationMs: 10_000,
    label: "Bidding ends in",
  });

  expect(timer().textContent).toBe("8s");
  advance(4000);
  expect(timer().textContent).toBe("4s");
  expect(urgent()).toBe("false");
  advance(1000);
  expect(timer().textContent).toBe("3s");
  expect(urgent()).toBe("true");
  advance(10_000);
  expect(timer().textContent).toBe("0s");
});

test("resets when a bid moves the deadline", async () => {
  const props = {
    deadline: NOW + OFFSET + 10_000,
    serverOffset: OFFSET,
    durationMs: 10_000,
    label: "Bidding ends in",
  };
  const { rerender } = render(Countdown, props);
  advance(8000);
  expect(timer().textContent).toBe("2s");
  expect(urgent()).toBe("true");

  // A bid lands: the server sets a new deadline, 10 seconds from its now.
  await rerender({ ...props, deadline: NOW + 8000 + OFFSET + 10_000 });
  advance(16);
  expect(timer().textContent).toBe("10s");
  expect(urgent()).toBe("false");
});
