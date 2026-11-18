import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { BID_CASES } from "#lib/draft/bid-cases.ts";
import { BEN, CAL, holding, viewOf } from "#lib/draft/fixtures.ts";
import { BID_REASONS } from "#lib/draft/messages.ts";
import BidPanel from "./BidPanel.svelte";

function renderPanel(build: typeof holding, viewer: string, bid = vi.fn()) {
  const { state, now } = build();
  render(BidPanel, { view: viewOf(state, viewer), you: viewer, now, bid });
  return bid;
}

const customButton = () => screen.getByRole<HTMLButtonElement>("button", { name: "Bid" });
const reason = () => screen.getByTestId("bid-reason").textContent!.trim();

describe("the controls follow canBid", () => {
  test.each(BID_CASES)("$expected", async ({ expected, build, viewer, amount }) => {
    renderPanel(build, viewer);

    await userEvent.type(screen.getByLabelText("Your own amount"), String(amount));

    expect(customButton().disabled).toBe(expected !== "ok");
    expect(reason()).toBe(expected === "ok" ? "" : BID_REASONS[expected]);
  });
});

test("the quick buttons bid $1 and $5 over the high bid", async () => {
  const bid = renderPanel(
    holding,
    CAL,
    vi.fn(async () => ({ ok: true as const })),
  );

  await userEvent.click(screen.getByRole("button", { name: /Bid \$4/ }));
  await userEvent.click(screen.getByRole("button", { name: /Bid \$8/ }));

  expect(bid.mock.calls).toEqual([[4], [8]]);
});

test("a quick button the player can't afford is off, and says why", () => {
  const { state, now } = holding();
  const view = viewOf(state, BEN);
  view.players[BEN] = { ...view.players[BEN]!, budget: 5 };
  render(BidPanel, { view, you: BEN, now, bid: vi.fn() });

  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$4/ }).disabled).toBe(false);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$8/ }).disabled).toBe(true);
  expect(reason()).toBe(`+$5: ${BID_REASONS.over_budget}`);
});

test("a bid waits for the server, and a refusal shows the reason", async () => {
  let answer!: (value: { ok: false; code: "too_low" }) => void;
  const bid = vi.fn(() => new Promise((resolve) => (answer = resolve)));
  renderPanel(holding, CAL, bid);

  await userEvent.click(screen.getByRole("button", { name: /Bid \$4/ }));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$4/ }).disabled).toBe(true);
  expect(reason()).toBe("Waiting for the server…");

  answer({ ok: false, code: "too_low" });
  expect((await screen.findByRole("alert")).textContent).toMatch(/Someone got there first/);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$4/ }).disabled).toBe(false);
});
