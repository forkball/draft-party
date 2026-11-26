import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { BID_CASES } from "#lib/draft/bid-cases.ts";
import { ANA, BEN, CAL, foldedOn, holding, outbid, passedOn, viewOf } from "#lib/draft/fixtures.ts";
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

// Why the bid button is off is in its tooltip.
const why = (name: RegExp) => screen.getByRole<HTMLButtonElement>("button", { name }).title;
const submit = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Bid \$/ });
const less = () => screen.getByRole<HTMLButtonElement>("button", { name: "$1 less" });
const more = () => screen.getByRole<HTMLButtonElement>("button", { name: "$1 more" });

// The dial starts at the high bid plus $1, so each moment in the table checks
// the bid button against what the rules say about that amount.
describe("the controls follow canBid", () => {
  test.each(BID_CASES)("the moment for $expected", ({ build, viewer }) => {
    const { state, now } = build();
    const view = viewOf(state, viewer);
    const plusOne = (view.lot?.highBid?.amount ?? 0) + 1;
    const expected = bidCheck(view, viewer, plusOne, now);
    renderPanel(build, viewer);

    expect(submit().disabled).toBe(expected !== "ok");
    expect(submit().title).toBe(expected === "ok" ? "" : BID_REASONS[expected]);
  });
});

describe("the dial", () => {
  test("starts $1 over the high bid, and bids what it's set to", async () => {
    const bid = renderPanel(
      holding,
      CAL,
      vi.fn(async () => ({ ok: true as const })),
    );
    expect(submit().textContent?.trim()).toBe("Bid $4");

    await userEvent.click(more());
    await userEvent.click(more());
    await userEvent.click(less());
    await userEvent.click(submit());

    expect(bid.mock.calls).toEqual([[5]]);
  });

  test("can't go below the minimum bid or above the budget", async () => {
    const { state, now } = holding();
    const view = viewOf(state, BEN);
    view.players[BEN] = { ...view.players[BEN]!, budget: 5 };
    render(BidPanel, { view, you: BEN, now, bid: vi.fn(), pass: vi.fn(), fold: vi.fn() });

    expect(less().disabled).toBe(true);
    await userEvent.click(more());
    expect(submit().textContent?.trim()).toBe("Bid $5");
    expect(more().disabled).toBe(true);
  });

  test("steps from the keyboard once per press", async () => {
    renderPanel(holding, CAL);
    more().focus();
    await userEvent.keyboard("{Enter}");
    expect(submit().textContent?.trim()).toBe("Bid $5");
  });

  test("drags sideways, within the minimum and the budget", async () => {
    renderPanel(holding, CAL);
    const slider = screen.getByRole("slider", { name: "Your bid" });

    // The test DOM has no layout, so a dollar is the 6px floor.
    await fireEvent.pointerDown(slider, { pointerId: 1, clientX: 100 });
    await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 160 });
    expect(submit().textContent?.trim()).toBe("Bid $14");
    await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 0 });
    expect(submit().textContent?.trim()).toBe("Bid $4");
    await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 9999 });
    expect(slider.getAttribute("aria-valuenow")).toBe("30");
    await fireEvent.pointerUp(slider, { pointerId: 1 });

    await fireEvent.pointerMove(slider, { pointerId: 1, clientX: 0 });
    expect(slider.getAttribute("aria-valuenow")).toBe("30");
  });

  test("works with the arrow keys, Page Up and Down, Home and End", async () => {
    renderPanel(holding, CAL);
    screen.getByRole("slider", { name: "Your bid" }).focus();

    await userEvent.keyboard("{ArrowRight}{ArrowUp}");
    expect(submit().textContent?.trim()).toBe("Bid $6");
    await userEvent.keyboard("{PageUp}{ArrowLeft}");
    expect(submit().textContent?.trim()).toBe("Bid $10");
    await userEvent.keyboard("{End}");
    expect(submit().textContent?.trim()).toBe("Bid $30");
    await userEvent.keyboard("{Home}");
    expect(submit().textContent?.trim()).toBe("Bid $4");
  });

  test("moves up to the new minimum when someone outbids it", async () => {
    const before = holding();
    const props = {
      view: viewOf(before.state, CAL),
      you: CAL,
      now: before.now,
      bid: vi.fn(),
      pass: vi.fn(),
      fold: vi.fn(),
    };
    const { rerender } = render(BidPanel, props);

    const after = outbid();
    await rerender({ ...props, view: viewOf(after.state, CAL), now: after.now });
    expect(submit().textContent?.trim()).toBe("Bid $7");
  });
});

test("a bid waits for the server, and a refusal shows the reason", async () => {
  let answer!: (value: { ok: false; code: "too_low" }) => void;
  const bid = vi.fn(() => new Promise((resolve) => (answer = resolve)));
  renderPanel(holding, CAL, bid);

  await userEvent.click(submit());
  expect(submit().disabled).toBe(true);

  answer({ ok: false, code: "too_low" });
  expect((await screen.findByRole("alert")).textContent).toMatch(/Someone got there first/);
  expect(submit().disabled).toBe(false);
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
