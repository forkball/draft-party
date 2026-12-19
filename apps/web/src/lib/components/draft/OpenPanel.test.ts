import { fireEvent, render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import OpenPanel, { OFFER_DEBOUNCE_MS } from "./OpenPanel.svelte";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function renderPanel(overrides: Record<string, unknown> = {}) {
  const props = {
    offerField: 1,
    min: 1,
    budget: 30,
    setOffer: vi.fn(async () => ({ ok: true as const })),
    open: vi.fn(async () => ({ ok: true as const })),
    skip: vi.fn(async () => ({ ok: true as const })),
    skipTo: "Ben" as string | null | undefined,
    skipsLeft: 5,
    ...overrides,
  };
  render(OpenPanel, props);
  return props;
}

const user = () => userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
const slider = () => screen.getByRole("slider", { name: "Your opening offer" });
const skipButton = () => screen.queryByRole<HTMLButtonElement>("button", { name: /^Skip/ });

test("the offer starts where the server has it, and says what it would leave you", () => {
  renderPanel({ offerField: 4 });
  expect(slider().getAttribute("aria-valuenow")).toBe("4");
  expect(screen.getByTestId("amount-left").textContent).toBe("$26 left");
  expect(screen.getByRole("button", { name: "Open at $4" })).toBeTruthy();
});

test("the offer runs from the minimum to everything you have", async () => {
  renderPanel({ budget: 10 });
  slider().focus();
  await user().keyboard("{ArrowLeft}");
  expect(slider().getAttribute("aria-valuenow")).toBe("1");
  await user().keyboard("{End}{ArrowRight}");
  expect(slider().getAttribute("aria-valuenow")).toBe("10");
});

test("moving the offer sends the offer field once, after it comes to rest", async () => {
  const props = renderPanel();
  slider().focus();

  await user().keyboard("{ArrowRight}{ArrowRight}{PageUp}");
  expect(props.setOffer).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(OFFER_DEBOUNCE_MS);
  expect(props.setOffer).toHaveBeenCalledOnce();
  expect(props.setOffer).toHaveBeenCalledWith(8);
});

test("dragging moves the offer too", async () => {
  const props = renderPanel();

  // The test DOM has no layout, so a dollar is the 6px floor.
  await fireEvent.pointerDown(slider(), { pointerId: 1, clientX: 100 });
  await fireEvent.pointerMove(slider(), { pointerId: 1, clientX: 130 });
  await fireEvent.pointerUp(slider(), { pointerId: 1 });
  expect(slider().getAttribute("aria-valuenow")).toBe("6");

  await vi.advanceTimersByTimeAsync(OFFER_DEBOUNCE_MS);
  expect(props.setOffer).toHaveBeenCalledWith(6);
});

test("Open sends the amount and waits for the server", async () => {
  let answer!: (value: { ok: true }) => void;
  const open = vi.fn(() => new Promise<{ ok: true }>((resolve) => (answer = resolve)));
  const props = renderPanel({ offerField: 4, open });

  await user().click(screen.getByRole("button", { name: "Open at $4" }));
  expect(open).toHaveBeenCalledWith(4);
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Opening…" }).disabled).toBe(true);

  answer({ ok: true });
  await vi.advanceTimersByTimeAsync(0);
  expect(screen.getByRole("button", { name: "Open at $4" })).toBeTruthy();
  // Opening sends the amount itself, so no offer update follows.
  await vi.advanceTimersByTimeAsync(OFFER_DEBOUNCE_MS);
  expect(props.setOffer).not.toHaveBeenCalled();
});

test("opening right after moving the offer doesn't send the offer field too", async () => {
  const props = renderPanel();
  slider().focus();
  await user().keyboard("{ArrowRight}");
  await user().click(screen.getByRole("button", { name: "Open at $2" }));

  await vi.advanceTimersByTimeAsync(OFFER_DEBOUNCE_MS);
  expect(props.open).toHaveBeenCalledWith(2);
  expect(props.setOffer).not.toHaveBeenCalled();
});

test("a refused opening shows the reason", async () => {
  renderPanel({ open: vi.fn(async () => ({ ok: false, code: "lot_closed" })) });

  await user().click(screen.getByRole("button", { name: "Open at $1" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/countdown already ran out/);
});

test("Skip says who opens instead and how many skips are left, and sends the skip", async () => {
  const props = renderPanel({ skipsLeft: 3 });
  expect(skipButton()!.textContent).toMatch(/Skip, so Ben opens instead\s*3 skips left/);

  await user().click(skipButton()!);
  expect(props.skip).toHaveBeenCalledOnce();
});

test("with one skip left, it says skip, not skips", () => {
  renderPanel({ skipsLeft: 1 });
  expect(skipButton()!.textContent).toMatch(/1 skip left/);
});

test("the last one to skip is told the artist is dropped", () => {
  renderPanel({ skipTo: null });
  expect(skipButton()!.textContent).toMatch(/Skip, and nobody gets this artist/);
});

test("no Skip when you can't skip", () => {
  renderPanel({ skipTo: undefined });
  expect(skipButton()).toBeNull();
});

test("with nobody else able to bid, there's no offer: claim for free or skip", async () => {
  const props = renderPanel({ claim: "alone" });

  expect(screen.queryByRole("slider")).toBeNull();
  await user().click(screen.getByRole("button", { name: "Claim for free" }));
  expect(props.open).toHaveBeenCalledWith(0);
  expect(skipButton()).toBeTruthy();
});

test("when everyone else skipped, there's no offer: claim for free or drop the artist", async () => {
  const props = renderPanel({ claim: "skipped", skipTo: null });

  expect(screen.queryByRole("slider")).toBeNull();
  await user().click(screen.getByRole("button", { name: "Claim for free" }));
  expect(props.open).toHaveBeenCalledWith(0);
  expect(skipButton()!.textContent).toMatch(/Skip, and nobody gets this artist/);
});

test("with no skips left, there's no Skip and it says why", () => {
  renderPanel({ skipTo: undefined, skipsLeft: 0 });
  expect(skipButton()).toBeNull();
  expect(screen.getByText("You've used all your skips, so you have to open.")).toBeTruthy();
});
