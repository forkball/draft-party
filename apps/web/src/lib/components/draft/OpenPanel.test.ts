import { render, screen } from "@testing-library/svelte";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import OpenPanel, { OFFER_DEBOUNCE_MS } from "./OpenPanel.svelte";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function renderPanel(overrides: Record<string, unknown> = {}) {
  const props = {
    offerField: 0,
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
const field = () => screen.getByLabelText("Your opening offer");

test("a burst of typing sends the offer field once, after a pause", async () => {
  const props = renderPanel();
  const typist = user();

  await typist.clear(field());
  await typist.type(field(), "12");
  expect(props.setOffer).not.toHaveBeenCalled();

  await vi.advanceTimersByTimeAsync(OFFER_DEBOUNCE_MS);
  expect(props.setOffer).toHaveBeenCalledOnce();
  expect(props.setOffer).toHaveBeenCalledWith(12);
});

test("an amount over the budget isn't sent, and says why", async () => {
  const props = renderPanel({ budget: 10 });
  const typist = user();

  await typist.clear(field());
  await typist.type(field(), "11");
  await vi.advanceTimersByTimeAsync(OFFER_DEBOUNCE_MS);

  expect(props.setOffer).not.toHaveBeenCalled();
  expect(screen.getByText("You have $10 left.")).toBeTruthy();
  expect(screen.getByRole<HTMLButtonElement>("button", { name: /Open at/ }).disabled).toBe(true);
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

test("a refused opening shows the reason", async () => {
  renderPanel({ open: vi.fn(async () => ({ ok: false, code: "lot_closed" })) });

  await user().click(screen.getByRole("button", { name: "Open at $0" }));

  expect((await screen.findByRole("alert")).textContent).toMatch(/countdown already ran out/);
});

test("Skip sends the skip", async () => {
  const props = renderPanel();
  expect(screen.queryByText(/nobody gets this artist/)).toBeNull();

  await user().click(screen.getByRole("button", { name: /^Skip this artist/ }));
  expect(props.skip).toHaveBeenCalledOnce();
});

test("the last one to skip is told the artist is dropped", () => {
  renderPanel({ skipTo: null });
  expect(screen.getByText(/nobody gets this artist/)).toBeTruthy();
});

test("no Skip when you can't skip", () => {
  renderPanel({ skipTo: undefined });
  expect(screen.queryByRole("button", { name: /^Skip this artist/ })).toBeNull();
});

test("with nobody else able to bid, there's no offer: claim for free or skip", async () => {
  const props = renderPanel({ claim: "alone" });

  expect(screen.queryByLabelText("Your opening offer")).toBeNull();
  await user().click(screen.getByRole("button", { name: "Claim for free" }));
  expect(props.open).toHaveBeenCalledWith(0);
  expect(screen.getByRole("button", { name: /^Skip this artist/ })).toBeTruthy();
});

test("when everyone else skipped, there's no offer: claim for free or drop the artist", async () => {
  const props = renderPanel({ claim: "skipped", skipTo: null });

  expect(screen.queryByLabelText("Your opening offer")).toBeNull();
  await user().click(screen.getByRole("button", { name: "Claim for free" }));
  expect(props.open).toHaveBeenCalledWith(0);
  expect(screen.getByText(/Everyone else skipped/)).toBeTruthy();
});

test("the Skip button says how many skips are left", () => {
  renderPanel({ skipsLeft: 3 });
  expect(screen.getByRole("button", { name: "Skip this artist 3 left" })).toBeTruthy();
});

test("with no skips left, there's no Skip and it says why", () => {
  renderPanel({ skipTo: undefined, skipsLeft: 0 });
  expect(screen.queryByRole("button", { name: /^Skip this artist/ })).toBeNull();
  expect(screen.getByText("You've used all your skips, so you have to open.")).toBeTruthy();
});
