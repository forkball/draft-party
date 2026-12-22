import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { describe, expect, test, vi } from "vitest";
import { BID_CASES } from "#lib/fixtures/bid-cases.ts";
import { ANA, BEN, CAL, holding, outbid, passedOn, skipped, viewOf } from "#lib/fixtures/draft.ts";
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
  });
  return bid;
}

// "Bid $4" while there's a bid to make, plain "Bid" when there isn't.
const submit = () => screen.getByRole<HTMLButtonElement>("button", { name: /^Bid( \$\d+)?$/ });
const slider = () => screen.getByRole("slider", { name: "Your bid" });
const dialled = () => slider().getAttribute("aria-valuenow");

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
    expect(dialled()).toBe("4");
    expect(submit().getAttribute("aria-label")).toBe("Bid $4");

    slider().focus();
    await userEvent.keyboard("{ArrowRight}");
    // Cal has $30, so a $5 bid would leave her $25.
    expect(screen.getByTestId("amount-left").textContent).toBe("$25 left");
    await userEvent.click(submit());

    expect(bid.mock.calls).toEqual([[5]]);
  });

  test("stops at the budget", async () => {
    const { state, now } = holding();
    const view = viewOf(state, BEN);
    view.players[BEN] = { ...view.players[BEN]!, budget: 5 };
    render(BidPanel, { view, you: BEN, now, bid: vi.fn(), pass: vi.fn() });

    slider().focus();
    await userEvent.keyboard("{PageUp}");
    expect(dialled()).toBe("5");
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(dialled()).toBe("4");
  });

  test("drags sideways, within the minimum and the budget", async () => {
    renderPanel(holding, CAL);
    const dial = slider();

    // The test DOM has no layout, so a dollar is the 6px floor.
    await fireEvent.pointerDown(dial, { pointerId: 1, clientX: 100 });
    await fireEvent.pointerMove(dial, { pointerId: 1, clientX: 160 });
    expect(dialled()).toBe("14");
    await fireEvent.pointerMove(dial, { pointerId: 1, clientX: 0 });
    expect(dialled()).toBe("4");
    await fireEvent.pointerMove(dial, { pointerId: 1, clientX: 9999 });
    expect(dial.getAttribute("aria-valuenow")).toBe("30");
    await fireEvent.pointerUp(dial, { pointerId: 1 });

    await fireEvent.pointerMove(dial, { pointerId: 1, clientX: 0 });
    expect(dial.getAttribute("aria-valuenow")).toBe("30");
  });

  test("works with the arrow keys, Page Up and Down, Home and End", async () => {
    renderPanel(holding, CAL);
    slider().focus();

    await userEvent.keyboard("{ArrowRight}{ArrowUp}");
    expect(dialled()).toBe("6");
    await userEvent.keyboard("{PageUp}{ArrowLeft}");
    expect(dialled()).toBe("10");
    await userEvent.keyboard("{End}");
    expect(dialled()).toBe("30");
    await userEvent.keyboard("{Home}");
    expect(dialled()).toBe("4");
  });

  test("moves up to the new minimum when someone outbids it", async () => {
    const before = holding();
    const props = {
      view: viewOf(before.state, CAL),
      you: CAL,
      now: before.now,
      bid: vi.fn(),
      pass: vi.fn(),
    };
    const { rerender } = render(BidPanel, props);

    const after = outbid();
    await rerender({ ...props, view: viewOf(after.state, CAL), now: after.now });
    expect(dialled()).toBe("7");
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

test("a player with no money can't bid on an artist whose opener skipped, and it says why", () => {
  const { state, now } = skipped();
  const view = viewOf(state, BEN);
  view.players[BEN] = { ...view.players[BEN]!, budget: 0 };
  render(BidPanel, { view, you: BEN, now, bid: vi.fn(), pass: vi.fn() });
  expect(screen.getByTestId("amount-status").textContent).toMatch("You're out of money");
  expect(submit().disabled).toBe(true);
});

describe("pass", () => {
  const button = (name: string) => screen.queryByRole<HTMLButtonElement>("button", { name });

  function renderWith(view: ReturnType<typeof viewOf>, you: string, now: number) {
    const ok = async () => ({ ok: true as const });
    const props = { view, you, now, bid: vi.fn(ok), pass: vi.fn(ok) };
    render(BidPanel, props);
    return props;
  }

  test("a bidder can pass", async () => {
    const { state, now } = holding();
    const props = renderWith(viewOf(state, CAL), CAL, now);

    await userEvent.click(button("Pass")!);
    expect(props.pass).toHaveBeenCalledOnce();
  });

  test("the high bidder can't, and its tooltip says why", () => {
    const { state, now } = holding();
    renderWith(viewOf(state, ANA), ANA, now);
    expect(button("Pass")!.disabled).toBe(true);
    expect(button("Pass")!.title).toBe(BID_REASONS.already_high_bidder);
  });

  test("after passing, there's nothing left to do on this lot", () => {
    const { state, now } = passedOn();
    renderWith(viewOf(state, BEN), BEN, now);
    expect(button("Pass")!.disabled).toBe(true);
    expect(submit().disabled).toBe(true);
  });

  test("a refused pass shows the reason", async () => {
    const { state, now } = holding();
    const props = renderWith(viewOf(state, CAL), CAL, now);
    props.pass.mockResolvedValueOnce({ ok: false, code: "lot_closed" } as never);

    await userEvent.click(button("Pass")!);
    expect((await screen.findByRole("alert")).textContent).toMatch(/Too late/);
  });
});

// With no bid to make, an amount would read like an offer, so the control says why instead.
describe("when there's no bid to make", () => {
  test.each([
    ["holding the high bid", holding, ANA, "You're winning", /^\$27 left if you win$/],
    ["after passing", passedOn, BEN, "You passed", /^\$30 left$/],
  ])("%s, it says so, with no amount to drag", (_, build, viewer, text, left) => {
    renderPanel(build, viewer);
    expect(screen.getByTestId("amount-status").textContent).toMatch(text);
    expect(screen.getByTestId("amount-left").textContent).toMatch(left);
    expect(screen.queryByRole("slider")).toBeNull();
    expect(submit().getAttribute("aria-label")).toBe("Bid");
  });
});
