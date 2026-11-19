import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { BID_CASES } from "#lib/draft/bid-cases.ts";
import { ANA, BEN, CAL, foldedOn, holding, passedOn, viewOf } from "#lib/draft/fixtures.ts";
import { BID_REASONS } from "#lib/draft/messages.ts";
import BidPanel from "./BidPanel.svelte";

function renderPanel(build: typeof holding, viewer: string, bid = vi.fn()) {
  const { state, now } = build();
  render(BidPanel, {
    view: viewOf(state, viewer),
    you: viewer,
    now,
    bid,
    pass: vi.fn(),
    fold: vi.fn(),
  });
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
  render(BidPanel, { view, you: BEN, now, bid: vi.fn(), pass: vi.fn(), fold: vi.fn() });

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

describe("pass and fold", () => {
  const button = (name: string) => screen.queryByRole<HTMLButtonElement>("button", { name });

  function renderWith(view: ReturnType<typeof viewOf>, you: string, now: number) {
    const ok = async () => ({ ok: true as const });
    const props = { view, you, now, bid: vi.fn(ok), pass: vi.fn(ok), fold: vi.fn(ok) };
    render(BidPanel, props);
    return props;
  }

  test("with three players in the lot, a bidder can pass or fold", async () => {
    const { state, now } = holding();
    const props = renderWith(viewOf(state, CAL), CAL, now);

    await userEvent.click(button("Pass")!);
    await userEvent.click(button("Fold")!);
    expect(props.pass).toHaveBeenCalledOnce();
    expect(props.fold).toHaveBeenCalledOnce();
  });

  test("with two players in the lot, there's only Pass", () => {
    const { state, now } = holding();
    const view = viewOf(state, BEN);
    const full = Array.from({ length: 5 }, (_, i) => ({ artistId: `x${i}`, tier: 1, price: 1 }));
    view.players[CAL] = { ...view.players[CAL]!, lineup: full };
    renderWith(view, BEN, now);

    expect(button("Pass")).not.toBeNull();
    expect(button("Fold")).toBeNull();
  });

  test("with two players in the lot, the options are just Claim and Pass", async () => {
    const { state, now } = holding();
    const view = viewOf(state, BEN);
    const full = Array.from({ length: 5 }, (_, i) => ({ artistId: `x${i}`, tier: 1, price: 1 }));
    view.players[CAL] = { ...view.players[CAL]!, lineup: full };
    const props = renderWith(view, BEN, now);

    await userEvent.click(screen.getByRole("button", { name: /Claim for \$4/ }));
    expect(props.bid).toHaveBeenCalledWith(4);
    expect(button("Pass")).not.toBeNull();
    expect(screen.queryByLabelText("Your own amount")).toBeNull();
  });

  test("the high bidder gets neither", () => {
    const { state, now } = holding();
    renderWith(viewOf(state, ANA), ANA, now);
    expect(button("Pass")).toBeNull();
    expect(button("Fold")).toBeNull();
  });

  test("after passing, a player can still fold, and the bids say why they're off", () => {
    const { state, now } = passedOn();
    renderWith(viewOf(state, BEN), BEN, now);
    expect(button("Pass")).toBeNull();
    expect(button("Fold")).not.toBeNull();
    expect(reason()).toBe(BID_REASONS.passed);
  });

  test("after folding, there's nothing left to do on this lot", () => {
    const { state, now } = foldedOn();
    renderWith(viewOf(state, BEN), BEN, now);
    expect(button("Pass")).toBeNull();
    expect(button("Fold")).toBeNull();
    expect(reason()).toBe(BID_REASONS.folded);
  });

  test("a refused pass shows the reason", async () => {
    const { state, now } = holding();
    const props = renderWith(viewOf(state, CAL), CAL, now);
    props.pass.mockResolvedValueOnce({ ok: false, code: "lot_closed" } as never);

    await userEvent.click(button("Pass")!);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too late/);
  });
});
