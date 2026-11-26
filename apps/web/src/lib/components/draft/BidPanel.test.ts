import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { BID_CASES } from "#lib/draft/bid-cases.ts";
import { ANA, BEN, CAL, foldedOn, holding, passedOn, viewOf } from "#lib/draft/fixtures.ts";
import { BID_REASONS } from "#lib/draft/messages.ts";
import { bidCheck } from "#lib/draft/view.ts";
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

// Why a quick bid is off is in its tooltip.
const why = (name: RegExp) => screen.getByRole<HTMLButtonElement>("button", { name }).title;

// The panel only offers the high bid plus $1 or $5, so each moment in the table
// checks the +$1 button against what the rules say about that amount.
describe("the controls follow canBid", () => {
  test.each(BID_CASES)("the moment for $expected", ({ build, viewer }) => {
    const { state, now } = build();
    const view = viewOf(state, viewer);
    const plusOne = (view.lot?.highBid?.amount ?? 0) + 1;
    const expected = bidCheck(view, viewer, plusOne, now);
    renderPanel(build, viewer);

    const [button] = screen.getAllByRole<HTMLButtonElement>("button", { name: /^Bid \$/ });
    expect(button!.disabled).toBe(expected !== "ok");
    expect(button!.title).toBe(expected === "ok" ? "" : BID_REASONS[expected]);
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

test("a quick button the player can't afford is off, and its tooltip says why", () => {
  const { state, now } = holding();
  const view = viewOf(state, BEN);
  view.players[BEN] = { ...view.players[BEN]!, budget: 5 };
  render(BidPanel, { view, you: BEN, now, bid: vi.fn(), pass: vi.fn(), fold: vi.fn() });

  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$4/ }).disabled).toBe(false);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$8/ }).disabled).toBe(true);
  expect(why(/Bid \$8/)).toBe(BID_REASONS.over_budget);
});

test("a bid waits for the server, and a refusal shows the reason", async () => {
  let answer!: (value: { ok: false; code: "too_low" }) => void;
  const bid = vi.fn(() => new Promise((resolve) => (answer = resolve)));
  renderPanel(holding, CAL, bid);

  await userEvent.click(screen.getByRole("button", { name: /Bid \$4/ }));
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$4/ }).disabled).toBe(true);

  answer({ ok: false, code: "too_low" });
  expect((await screen.findByRole("alert")).textContent).toMatch(/Someone got there first/);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Bid \$4/ }).disabled).toBe(false);
});

describe("bidding an amount", () => {
  const field = () => screen.getByRole<HTMLInputElement>("spinbutton", { name: "Your bid" });
  const submit = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Bid( \$\d+)?$/ });

  test("a typed amount is bid, and the field clears after", async () => {
    const bid = renderPanel(
      holding,
      CAL,
      vi.fn(async () => ({ ok: true as const })),
    );

    await userEvent.type(field(), "17");
    expect(submit().textContent?.trim()).toBe("Bid $17");
    await userEvent.click(submit());

    expect(bid.mock.calls).toEqual([[17]]);
    expect(field().value).toBe("");
  });

  test("Enter submits the amount", async () => {
    const bid = renderPanel(
      holding,
      CAL,
      vi.fn(async () => ({ ok: true as const })),
    );

    await userEvent.type(field(), "9{Enter}");
    expect(bid.mock.calls).toEqual([[9]]);
  });

  test("an amount that doesn't beat the high bid is off, with the minimum under the field", async () => {
    const bid = renderPanel(holding, CAL);

    await userEvent.type(field(), "3{Enter}");
    expect(submit().disabled).toBe(true);
    expect(screen.getByText("Bid at least $4.")).toBeTruthy();
    expect(bid).not.toHaveBeenCalled();
  });

  test("an amount over the budget is off, and says why", async () => {
    renderPanel(holding, CAL);

    await userEvent.type(field(), "999");
    expect(submit().disabled).toBe(true);
    expect(screen.getByText(BID_REASONS.over_budget)).toBeTruthy();
  });

  test("an empty field can't be submitted", () => {
    renderPanel(holding, CAL);
    expect(submit().disabled).toBe(true);
  });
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

  test("the high bidder gets neither", () => {
    const { state, now } = holding();
    renderWith(viewOf(state, ANA), ANA, now);
    expect(button("Pass")).toBeNull();
    expect(button("Fold")).toBeNull();
  });

  test("after passing, a player can still fold, and the bids' tooltips say why they're off", () => {
    const { state, now } = passedOn();
    renderWith(viewOf(state, BEN), BEN, now);
    expect(button("Pass")).toBeNull();
    expect(button("Fold")).not.toBeNull();
    expect(why(/Bid \$4/)).toBe(BID_REASONS.passed);
  });

  test("after folding, there's nothing left to do on this lot", () => {
    const { state, now } = foldedOn();
    renderWith(viewOf(state, BEN), BEN, now);
    expect(button("Pass")).toBeNull();
    expect(button("Fold")).toBeNull();
    expect(why(/Bid \$4/)).toBe(BID_REASONS.folded);
  });

  test("a refused pass shows the reason", async () => {
    const { state, now } = holding();
    const props = renderWith(viewOf(state, CAL), CAL, now);
    props.pass.mockResolvedValueOnce({ ok: false, code: "lot_closed" } as never);

    await userEvent.click(button("Pass")!);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too late/);
  });
});
